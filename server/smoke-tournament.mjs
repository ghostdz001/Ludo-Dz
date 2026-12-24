// Phase 3.7G knockout-tournament drill: 2 scripted humans + 2 server bots.
// sf1 (seats 0v1, the humans) -> sf2 (seats 2v3, both bots) -> final (winners).
// Usage:
//   LUDO_AI_DELAY_MS=120 PORT=4001 npm run server
//   SMOKE_TOURNAMENT_URL=http://localhost:4001 node server/smoke-tournament.mjs
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_TOURNAMENT_URL || 'http://localhost:4001';
const runId = Date.now().toString(36);
let seq = 0;
const fail = (m) => { throw new Error(m); };
const ok = (m) => console.log('  PASS', m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


function makeClient(name, userId) {
  const socket = io(URL, { transports: ['websocket'], reconnection: false, auth: { userId } });
  const snaps = new Map(); // matchId -> latest payload (snapshot OR events)
  const finishes = new Map(); // matchId -> finished payload
  const record = (m) => { if (m?.matchId) snaps.set(m.matchId, m); };
  socket.on('match:snapshot', record);
  socket.on('match:events', record);
  socket.on('match:finished', (m) => { record(m); if (m?.matchId) finishes.set(m.matchId, m); });
  const waitFor = (pred, label) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`timeout waiting for ${label}`)), 60000);
      const iv = setInterval(() => {
        let v; try { v = pred(); } catch { v = null; }
        if (v !== undefined && v !== null && v !== false) { clearTimeout(t); clearInterval(iv); resolve(v); }
      }, 100);
    });
  return {
    socket, snaps, finishes, name, userId, waitFor,
    emitAck(event, payload) {
      return new Promise((resolve) => {
        socket.timeout(6000).emit(event, payload, (err, res) => resolve(err ? { error: 'timeout' } : res));
      });
    },
    connect: () => new Promise((r) => socket.on('connect', r)),
  };
}

const winnerOf = (fin) =>
  fin?.events?.find((e) => e.type === 'winner')?.color ?? fin?.result?.winnerColor ?? null;

/** Drive the human seats of one match until finished; returns the finished payload. */
async function driveMatch(clients, matchId, label) {
  await Promise.any(clients.map((c) => c.waitFor(() => c.snaps.get(matchId) || null, `snapshot ${label}`)));
  const deadline = Date.now() + 300000;
  let lastKey = '';
  while (Date.now() < deadline) {
    const fin = clients[0].finishes.get(matchId) ?? clients[1]?.finishes.get(matchId);
    if (fin) return fin;
    // Freshest snapshot across both clients (highest version wins).
    let m = null;
    for (const c of clients) {
      const s = c.snaps.get(matchId);
      if (s && (!m || (s.version ?? 0) > (m.version ?? 0))) m = s;
    }
    const st = m?.state;
    if (!st) { await sleep(120); continue; }
    if (st.phase === 'finished') { await sleep(120); continue; }
    const turn = st.players?.[st.currentPlayerIndex];
    const seat = m.seats?.find((s) => s.color === turn?.color);
    if (!seat || seat.isBot) { await sleep(120); continue; } // server drives bots
    const owner = clients.find((c) => c.userId === seat.userId);
    if (!owner) { await sleep(120); continue; }
    const key = `${m.version}|${st.phase}|${turn.color}|${st.diceValue}`;
    if (key === lastKey) { await sleep(100); continue; }
    lastKey = key;
    const intentId = `t-${matchId}-${++seq}-${runId}`;
    if (st.phase === 'roll') {
      const r = await owner.emitAck('match:roll', { matchId, intentId });
      if (!r?.ok) lastKey = ''; // rejected (race) — retry on next poll
    } else if (st.phase === 'move') {
      let moved = false;
      for (const tokenIndex of [0, 1, 2, 3]) {
        const r = await owner.emitAck('match:move', { matchId, intentId: `${intentId}-${tokenIndex}`, tokenIndex });
        if (r?.ok) { moved = true; break; }
      }
      if (!moved) lastKey = '';
    }
  }
  fail(`driveMatch timeout for ${label}`);
}

async function main() {
  console.log('tournament drill: connecting two humans…');
  const host = makeClient('host', `host-${runId}`);
  const guest = makeClient('guest', `guest-${runId}`);
  await Promise.all([host.connect(), guest.connect()]);
  let latestRoom = null;
  host.socket.on('room:updated', (r) => { latestRoom = r; });
  guest.socket.on('room:updated', (r) => { latestRoom = r; });

  const joined = await host.emitAck('room:create', { name: 'Host' });
  if (!joined?.room?.code) fail('create failed ' + JSON.stringify(joined));
  const code = joined.room.code;
  const gj = await guest.emitAck('room:join', { code, name: 'Guest' });
  if (!gj?.ok) fail('guest join failed ' + JSON.stringify(gj));

  const filled = await host.emitAck('room:fillBots', {
    code,
    bots: [
      { name: 'Bot Blue', characterId: 'bot-blue' },
      { name: 'Bot Yellow', characterId: 'bot-yellow' },
    ],
  });
  if (!filled?.ok) fail('fillBots failed ' + JSON.stringify(filled));
  const t0 = Date.now();
  while (Date.now() - t0 < 8000 && !(latestRoom && latestRoom.seats.length === 4)) await sleep(150);
  if (!latestRoom || latestRoom.seats.length !== 4) fail(`expected 4 seats, got ${latestRoom?.seats?.length}`);
  ok('guest joined 4-seat room');

  const tgl = await host.emitAck('room:tournament', { code, enabled: true });
  if (!tgl?.ok) fail('tournament enable failed ' + JSON.stringify(tgl));
  ok('tournament enabled by host');

  const r1 = await host.emitAck('room:ready', { code, ready: true });
  const r2 = await guest.emitAck('room:ready', { code, ready: true });
  if (!r1?.ok || !r2?.ok) fail(`ready failed host=${JSON.stringify(r1)} guest=${JSON.stringify(r2)}`);

  const started = await host.emitAck('room:start', { code });
  if (!started?.ok) fail('tournament start failed ' + JSON.stringify(started));
  ok('tournament start accepted');

  const sf1 = await driveMatch([host, guest], started.matchId, 'sf1');
  const sf1Snap = host.snaps.get(started.matchId);
  if (sf1Snap?.leg !== 'sf1') fail(`sf1 leg mismatch: ${sf1Snap?.leg}`);
  if (!sf1.nextMatchId) fail('sf1 finished without nextMatchId');
  ok(`sf1 finished (winner ${winnerOf(sf1)}, next queued)`);

  const sf2 = await driveMatch([host, guest], sf1.nextMatchId, 'sf2');
  const sf2Snap = host.snaps.get(sf1.nextMatchId);
  if (sf2Snap?.leg !== 'sf2') fail(`sf2 leg mismatch: ${sf2Snap?.leg}`);
  if (!sf2.nextMatchId) fail('sf2 finished without nextMatchId');
  ok('sf2 finished with nextMatchId (bots only)');

  const fin = await driveMatch([host, guest], sf2.nextMatchId, 'final');
  const finSnap = host.snaps.get(sf2.nextMatchId);
  if (finSnap?.leg !== 'final') fail(`final leg mismatch: ${finSnap?.leg}`);
  const champ = fin.champion;
  const win = winnerOf(fin);
  if (!champ || champ !== win) fail(`champion ${champ} != winner ${win}`);
  ok(`final finished, champion=${champ} — TOURNAMENT DRILL PASS`);

  host.socket.close(); guest.socket.close();
  process.exit(0);
}

main().catch((e) => { console.error('TOURNAMENT DRILL ERROR', e); process.exit(2); });
