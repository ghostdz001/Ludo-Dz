/**
 * Phase 3.7 smoke test — two scripted Socket.IO clients play a full
 * match against the authoritative server (server/server.ts).
 * Precondition: server running (npm run server, PORT env, default 4000).
 * Run: npm run server:smoke
 */
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_URL ?? 'http://localhost:4000';
let failures = 0;
function check(name, cond, extra = '') {
  if (cond) {
    console.log(`  PASS ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

function connect(userId, token = null) {
  const socket = io(URL, {
    auth: token ? { userId, token } : { userId },
    transports: ['polling', 'websocket'],
    reconnection: false,
    timeout: 8000,
  });
  socket.on('auth:issued', (d) => {
    socket.sessionToken = d.token;
  });
  return socket;
}

function waitFor(socket, event, predicate, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    const handler = (data) => {
      try {
        if (!predicate || predicate(data)) {
          clearTimeout(timer);
          socket.off(event, handler);
          resolve(data);
        }
      } catch (e) {
        clearTimeout(timer);
        socket.off(event, handler);
        reject(e);
      }
    };
    socket.on(event, handler);
  });
}

async function main() {
  // Unique userIds per run: the server now binds token sessions to userIds.
  const RUN = Date.now().toString(36);
  const A_ID = `smoke-a-${RUN}`;
  const B_ID = `smoke-b-${RUN}`;
  console.log('smoke: connecting clients A (host) and B (guest)…');
  const a = connect(A_ID);
  const b = connect(B_ID);
  await Promise.all([
    waitFor(a, 'connect', null, 8000),
    waitFor(b, 'connect', null, 8000),
  ]);

  // --- Room lifecycle -------------------------------------------------
  const created = await a.timeout(5000).emitWithAck('room:create', {
    name: 'SmokeHost',
    characterId: 'fares-alger',
    targetPlayers: 2,
  });
  check('create room ok', created.ok === true, JSON.stringify(created));
  const code = created.room.code;
  check('room code shape', /^[A-Z0-9]{6}$/.test(code), code);

  const bSawRoom = waitFor(b, 'room:updated', (r) => r.code === code && r.seats.length === 2);
  const joined = await b.timeout(5000).emitWithAck('room:join', {
    code,
    name: 'SmokeGuest',
    characterId: 'yasmin',
  });
  check('join room ok', joined.ok === true, JSON.stringify(joined));
  await bSawRoom;
  check('guest received post-join room broadcast with both seats', true);

  // Wrong-turn + ready/start guards
  const earlyStart = await a.timeout(5000).emitWithAck('room:start', { code });
  check('start rejected before ready', earlyStart.ok === false, JSON.stringify(earlyStart));

  await a.timeout(5000).emitWithAck('room:ready', { code, ready: true });
  await b.timeout(5000).emitWithAck('room:ready', { code, ready: true });

  // --- Match start -----------------------------------------------------
  const snapshots = { a: null, b: null };
  a.on('match:snapshot', (p) => { snapshots.a = p; });
  b.on('match:snapshot', (p) => { snapshots.b = p; });
  const started = await a.timeout(5000).emitWithAck('room:start', { code });
  check('host starts match', started.ok === true, JSON.stringify(started));
  const matchId = started.matchId;
  await new Promise((r) => setTimeout(r, 600));
  check('both clients got snapshot', snapshots.a?.matchId === matchId && snapshots.b?.matchId === matchId);
  check('initial version is 1', snapshots.a?.version === 1, String(snapshots.a?.version));

  // Deterministic wrong-turn probe: host (seat 0) moves first, guest must be rejected.
  const wrongFirst = await b.timeout(5000).emitWithAck('match:roll', { matchId, intentId: 'wrong-first' });
  check('wrong-turn roll rejected at match start', wrongFirst.ok === false && wrongFirst.error === 'not-your-turn', JSON.stringify(wrongFirst));

  // --- Phase 3.7D drills: room chat + spectator -----------------------
  const chatSeen = waitFor(b, 'chat:message', (m) => m.text === 'hello from host', 8000);
  a.emit('chat:send', { code, text: 'hello from host' });
  const chatMsg = await chatSeen;
  check('chat message delivered to room peer', chatMsg.name === 'SmokeHost' && chatMsg.kind === 'chat');

  const histPromise = waitFor(a, 'chat:history', (msgs) => Array.isArray(msgs) && msgs.some((m) => m.text === 'hello from host'), 8000);
  a.emit('chat:history', { code });
  await histPromise;
  check('chat history includes earlier message', true);

  const spectator = connect(`smoke-spectator-${RUN}`);
  await waitFor(spectator, 'connect', null, 8000);
  const specBad = await spectator.timeout(5000).emitWithAck('match:spectate', { code: 'ZZZZZZ' });
  check('spectate unknown room rejected', specBad.ok === false, JSON.stringify(specBad));
  const specSnapPromise = waitFor(spectator, 'match:snapshot', (p2) => p2.matchId === matchId, 8000);
  const specAck = await spectator.timeout(5000).emitWithAck('match:spectate', { code });
  check('spectate live match accepted', specAck.ok === true && specAck.matchId === matchId, JSON.stringify(specAck));
  await specSnapPromise;
  check('spectator received live snapshot', true);
  spectator.disconnect();

  // --- Play loop -------------------------------------------------------
  const clients = {
    a: { socket: a, userId: A_ID, latest: snapshots.a },
    b: { socket: b, userId: B_ID, latest: snapshots.b },
  };
  let finishedPayload = null;
  for (const key of ['a', 'b']) {
    clients[key].socket.on('match:events', (p) => {
      if (!clients[key].latest || p.version > clients[key].latest.version) clients[key].latest = p;
    });
    clients[key].socket.on('match:finished', (p) => {
      finishedPayload = p;
      clients[key].latest = p;
    });
  }

  const seatUserByColor = (p) => Object.fromEntries(p.seats.map((s) => [s.color, s.userId]));
  let steps = 0;
  let dupChecked = false;
  while (!finishedPayload && steps < 600) {
    steps += 1;
    const any = clients.a.latest;
    if (!any) throw new Error('no state');
    const state = any.state;
    if (state.phase === 'finished') break;
    const users = seatUserByColor(any);
    const currentUser = users[state.players[state.currentPlayerIndex].color];
    const mine = clients.a.userId === currentUser ? clients.a : clients.b;
    if (mine.userId !== currentUser) throw new Error('turn owner resolution failed');

    if (state.phase === 'roll') {
      const intentId = `roll-${steps}-${mine.userId}`;
      let ack = await mine.socket.timeout(5000).emitWithAck('match:roll', { matchId, intentId });
      for (let attempt = 0; ack?.error === 'rate-limited' && attempt < 10; attempt += 1) {
        await new Promise((r) => setTimeout(r, 300));
        ack = await mine.socket.timeout(5000).emitWithAck('match:roll', { matchId, intentId });
      }
      check(`step ${steps}: roll accepted`, ack.ok === true, JSON.stringify(ack));
      if (!dupChecked) {
        dupChecked = true;
        await new Promise((r) => setTimeout(r, 500)); // let the roll broadcast land
        const vAfter = mine.latest?.version;
        const dup = await mine.socket.timeout(5000).emitWithAck('match:roll', { matchId, intentId });
        check('duplicate roll intent acknowledged as duplicate', dup.ok === true && dup.duplicate === true, JSON.stringify(dup));
        await new Promise((r) => setTimeout(r, 500));
        check('duplicate caused no extra version', mine.latest?.version === vAfter, `after=${vAfter} now=${mine.latest?.version}`);
      }
    } else if (state.phase === 'move') {
      let moved = false;
      for (let token = 0; token < 4 && !moved; token += 1) {
        const intentId = `move-${steps}-${token}-${mine.userId}`;
        let ack = await mine.socket.timeout(5000).emitWithAck('match:move', {
          matchId,
          intentId,
          tokenIndex: token,
        });
        for (let attempt = 0; ack?.error === 'rate-limited' && attempt < 10; attempt += 1) {
          await new Promise((r) => setTimeout(r, 300));
          ack = await mine.socket.timeout(5000).emitWithAck('match:move', {
            matchId,
            intentId,
            tokenIndex: token,
          });
        }
        moved = ack.ok === true;
      }
      check(`step ${steps}: legal move found`, moved === true);
    }
    // Brief settle for broadcasts to land.
    await new Promise((r) => setTimeout(r, 120));
    if (finishedPayload) break;
    // Reconnect drill once, mid-match.
    if (steps === 6) {
      console.log('  …reconnect drill: dropping client B socket');
      const before = clients.b.latest?.version ?? 0;
      b.disconnect();
      await new Promise((r) => setTimeout(r, 400));
      const b2 = connect(B_ID, b.sessionToken ?? null);
      check('reconnect presented session token', !!b.sessionToken);
      await waitFor(b2, 'connect', null, 8000);
      clients.b.socket = b2;
      b2.on('match:events', (p) => {
        if (!clients.b.latest || p.version > clients.b.latest.version) clients.b.latest = p;
      });
      b2.on('match:finished', (p) => { finishedPayload = p; clients.b.latest = p; });
      const resyncWait = waitFor(b2, 'match:snapshot', (p) => p.matchId === matchId, 8000);
      await b2.timeout(5000).emitWithAck('room:join', { code, name: 'SmokeGuest', characterId: 'yasmin' });
      b2.emit('match:resync', { matchId });
      const snap = await resyncWait;
      check('reconnected client resynced snapshot', snap.version >= before, `before=${before} snap=${snap.version}`);
      clients.b.latest = snap;
    }
  }

  check('match finished', finishedPayload !== null);
  if (finishedPayload) {
    check('result present with winner', !!finishedPayload.result?.winnerColor);
    check(
      'winner matches final state',
      finishedPayload.result.winnerColor === finishedPayload.state.winnerColor,
    );
    check('rankings length equals players', finishedPayload.result.rankings.length === finishedPayload.state.players.length);
  }
  check('played a real sequence of steps', steps > 10, `steps=${steps}`);

  // --- Phase 3.7E drills: token impersonation, chat rate limit, bad payloads, healthz ---
  const impostor = connect(A_ID); // known userId, no token
  const rejected = await waitFor(impostor, 'disconnect', null, 6000).then(() => true).catch(() => false);
  check('impersonator without token disconnected', rejected);

  let limited = 0;
  for (let i = 0; i < 16; i += 1) {
    try {
      const ack = await a.timeout(4000).emitWithAck('chat:send', { code, text: `flood ${i}` });
      if (ack && ack.ok === false && ack.error === 'rate-limited') limited += 1;
    } catch {
      /* timeouts also fine here */
    }
  }
  check('chat flood rate-limited', limited >= 1, `limited=${limited}`);

  const bad = connect(`smoke-bad-${RUN}`);
  await waitFor(bad, 'connect', null, 8000);
  const badAck = await bad.timeout(5000).emitWithAck('room:create', { name: 42, characterId: { x: 1 }, targetPlayers: 'banana' });
  check('malformed create sanitized without crash', badAck.ok === true && /^[A-Z0-9]{6}$/.test(badAck.room?.code ?? ''), JSON.stringify(badAck));
  bad.disconnect();

  try {
    const health = await fetch(`${URL}/healthz`);
    const body = await health.json();
    check('healthz endpoint ok', health.ok && body.ok === true && typeof body.rooms === 'number');
  } catch (e) {
    check('healthz endpoint ok', false, String(e));
  }

  a.disconnect();
  b.disconnect();
  console.log(failures === 0 ? '\nSMOKE PASS' : `\nSMOKE FAIL (${failures})`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('SMOKE ERROR', e);
  process.exit(1);
});
