/**
 * Phase 3.7D drill — disconnect grace + AI takeover.
 * Precondition: a server started with a SHORT grace, e.g.
 *   LUDO_GRACE_MS=2000 LUDO_DATA_FILE=server/data-smoke.json PORT=4001 npm run server
 * Run: SMOKE_GRACE_URL=http://localhost:4001 node server/smoke-grace.mjs
 * The guest disconnects right after the match starts; the host keeps
 * playing; after the grace expires the server AI must take over the
 * guest seat (system chat + guest-coloured moves while disconnected).
 */
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_GRACE_URL ?? 'http://localhost:4001';
let failures = 0;
function check(name, cond, extra = '') {
  if (cond) console.log(`  PASS ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

function connect(userId) {
  return io(URL, { auth: { userId }, transports: ['polling', 'websocket'], reconnection: false, timeout: 8000 });
}

function waitFor(socket, event, predicate, timeoutMs = 30000) {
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
  console.log('grace drill: connecting host + guest…');
  const a = connect('grace-a');
  const b = connect('grace-b');
  await Promise.all([waitFor(a, 'connect', null, 8000), waitFor(b, 'connect', null, 8000)]);

  const created = await a.timeout(5000).emitWithAck('room:create', {
    name: 'GraceHost',
    characterId: 'fares-alger',
    targetPlayers: 2,
  });
  const code = created.room.code;
  const joined = await b.timeout(5000).emitWithAck('room:join', {
    code,
    name: 'GraceGuest',
    characterId: 'amira-annaba',
  });
  check('guest joined', joined.ok === true);

  await a.timeout(5000).emitWithAck('room:ready', { code, ready: true });
  await b.timeout(5000).emitWithAck('room:ready', { code, ready: true });
  const started = await a.timeout(5000).emitWithAck('room:start', { code });
  const matchId = started.matchId;
  check('match started', started.ok === true && !!matchId);

  let latest = null;
  let takeoverChat = false;
  let guestMovedWhileAway = false;
  a.on('match:snapshot', (p) => { latest = p; });
  a.on('match:events', (p) => {
    latest = p;
    const evs = p.events ?? [];
    if (evs.some((e) => e.color === 'red' && (e.type === 'rolled' || e.type === 'moved'))) {
      guestMovedWhileAway = true;
    }
  });
  a.on('match:finished', (p) => { latest = p; });
  a.on('chat:message', (m) => {
    if (m.kind === 'system' && m.system === 'takeover') takeoverChat = true;
  });

  await waitFor(a, 'match:snapshot', (p) => p.matchId === matchId, 8000);

  // Guest vanishes entirely (no reconnect).
  b.disconnect();
  console.log('  …guest disconnected; host plays on…');

  const deadline = Date.now() + 45_000;
  let seq = 0;
  while (Date.now() < deadline && !(takeoverChat && guestMovedWhileAway)) {
    const p = latest;
    if (!p || p.state.phase === 'finished') break;
    const state = p.state;
    const current = state.players[state.currentPlayerIndex];
    const mySeat = p.seats.find((s) => s.userId === 'grace-a');
    if (mySeat && mySeat.color === current.color) {
      seq += 1;
      try {
        if (state.phase === 'roll') {
          await a.timeout(5000).emitWithAck('match:roll', { matchId, intentId: `g-${seq}` });
        } else if (state.phase === 'move') {
          // Ask the server via a fresh snapshot state: pick first legal using engine-free guess:
          // state.diceValue known; simplest: try tokens 0..3 until accepted (server validates).
          for (let t = 0; t < 4; t += 1) {
            const ack = await a.timeout(5000).emitWithAck('match:move', { matchId, intentId: `g-${seq}-${t}`, tokenIndex: t });
            if (ack.ok) break;
          }
        }
      } catch {
        /* retry next loop */
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  check('takeover system chat received', takeoverChat);
  check('AI moved the disconnected guest seat', guestMovedWhileAway);
  check('host still received snapshots', !!latest && latest.matchId === matchId);

  a.disconnect();
  console.log(failures === 0 ? '\nGRACE DRILL PASS' : `\nGRACE DRILL FAIL (${failures})`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('GRACE DRILL ERROR', e);
  process.exit(2);
});
