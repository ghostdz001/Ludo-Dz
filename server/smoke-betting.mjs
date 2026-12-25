// Phase 3.7M drill: host sets a room stake (room:stake), two humans
// play a friendly match; the server must collect stake×2, pay the pot
// to the winner, and reflect balances via scores:list.
// Usage:
//   LUDO_AI_DELAY_MS=120 LUDO_DATA_FILE=/tmp/ludo-betting.json PORT=4003 npm run server
//   SMOKE_BETTING_URL=http://localhost:4003 node server/smoke-betting.mjs
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_BETTING_URL || 'http://localhost:4003';
const runId = Date.now().toString(36);
let seq = 0;
const fail = (m) => { throw new Error(m); };
const ok = (m) => console.log('  PASS', m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeClient(name, userId) {
  const socket = io(URL, { transports: ['websocket'], reconnection: false, auth: { userId } });
  const snaps = new Map();
  const finishes = new Map();
  const record = (m) => { if (m?.matchId) snaps.set(m.matchId, m); };
  socket.on('match:snapshot', record);
  socket.on('match:events', record);
  socket.on('match:finished', (m) => { record(m); if (m?.matchId) finishes.set(m.matchId, m); });
  const waitFor = (pred, label) => new Promise((resolve, reject) => {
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

async function driveMatch(clients, matchId) {
  await Promise.any(clients.map((c) => c.waitFor(() => c.snaps.get(matchId) || null, `snapshot ${matchId}`)));
  const deadline = Date.now() + 300000;
  let lastKey = '';
  while (Date.now() < deadline) {
    const fin = clients[0].finishes.get(matchId) ?? clients[1]?.finishes.get(matchId);
    if (fin) return fin;
    let m = null;
    for (const c of clients) {
      const s = c.snaps.get(matchId);
      if (s && (!m || (s.version ?? 0) > (m.version ?? 0))) m = s;
    }
    const st = m?.state;
    if (!st || st.phase === 'finished') { await sleep(120); continue; }
    const turn = st.players?.[st.currentPlayerIndex];
    const seat = m.seats?.find((s) => s.color === turn?.color);
    if (!seat || seat.isBot) { await sleep(120); continue; }
    const owner = clients.find((c) => c.userId === seat.userId);
    if (!owner) { await sleep(120); continue; }
    const key = `${m.version}|${st.phase}|${turn.color}|${st.diceValue}`;
    if (key === lastKey) { await sleep(100); continue; }
    lastKey = key;
    const intentId = `s-${matchId}-${++seq}-${runId}`;
    if (st.phase === 'roll') {
      const r = await owner.emitAck('match:roll', { matchId, intentId });
      if (!r?.ok) lastKey = '';
    } else if (st.phase === 'move') {
      let moved = false;
      for (const tokenIndex of [0, 1, 2, 3]) {
        const r = await owner.emitAck('match:move', { matchId, intentId: `${intentId}-${tokenIndex}`, tokenIndex });
        if (r?.ok) { moved = true; break; }
      }
      if (!moved) lastKey = '';
    }
  }
  fail('driveMatch timeout');
}

async function main() {
  console.log('betting drill: host stake 100, two humans…');
  const a = makeClient('A', `bettor-a-${runId}`);
  const b = makeClient('B', `bettor-b-${runId}`);
  await Promise.all([a.connect(), b.connect()]);

  const created = await a.emitAck('room:create', { name: 'BettorA', targetPlayers: 2 });
  if (!created?.room?.code) fail('create failed ' + JSON.stringify(created));
  const code = created.room.code;
  const joined = await b.emitAck('room:join', { code, name: 'BettorB' });
  if (!joined?.ok) fail('join failed ' + JSON.stringify(joined));

  const stake = await a.emitAck('room:stake', { code, stake: 100 });
  if (!stake?.ok) fail('room:stake failed ' + JSON.stringify(stake));
  ok('host set stake=100');

  await a.emitAck('room:ready', { code, ready: true });
  await b.emitAck('room:ready', { code, ready: true });
  const started = await a.emitAck('room:start', { code });
  if (!started?.ok) fail('start failed ' + JSON.stringify(started));
  ok('match started');

  const fin = await driveMatch([a, b], started.matchId);
  const winnerColor = fin.events?.find((e) => e.type === 'winner')?.color;
  ok(`match finished (winner ${winnerColor}), pot=${fin.pot}`);
  if (fin.pot !== 200) fail(`pot wrong: ${fin.pot}`);

  await sleep(400);
  const listA = await a.emitAck('scores:list', {});
  const listB = await b.emitAck('scores:list', {});
  if (!listA?.ok || !listB?.ok) fail(`scores:list failed A=${JSON.stringify(listA)} B=${JSON.stringify(listB)}`);
  const winnerUserId = fin.seats.find((s) => s.color === winnerColor)?.userId;
  const winnerList = winnerUserId === a.userId ? listA : listB;
  const loserList = winnerList === listA ? listB : listA;
  console.log(`  winner me: ${JSON.stringify(winnerList.me)}`);
  console.log(`  loser me: ${JSON.stringify(loserList.me)}`);
  if (winnerList.me?.wallet !== 1100) fail(`winner wallet wrong: ${winnerList.me?.wallet} (expected 1100)`);
  if (loserList.me?.wallet !== 900) fail(`loser wallet wrong: ${loserList.me?.wallet} (expected 900)`);
  ok(`wallets settled — winner 1100, loser 900 — BETTING DRILL PASS`);

  a.socket.close(); b.socket.close();
  process.exit(0);
}

main().catch((e) => { console.error('BETTING DRILL ERROR', e); process.exit(2); });
