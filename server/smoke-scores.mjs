// Phase 3.7L drill: two scripted humans play a friendly online match
// to completion; the server must award points (captures×15 +
// finished×25 + win 100), persist season totals, broadcast
// scores:updated, and answer scores:list with me/top consistent.
// Usage:
//   LUDO_AI_DELAY_MS=120 LUDO_DATA_FILE=/tmp/ludo-scores.json PORT=4002 npm run server
//   SMOKE_SCORES_URL=http://localhost:4002 node server/smoke-scores.mjs
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_SCORES_URL || 'http://localhost:4002';
const runId = Date.now().toString(36);
let seq = 0;
const fail = (m) => { throw new Error(m); };
const ok = (m) => console.log('  PASS', m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeClient(name, userId) {
  const socket = io(URL, { transports: ['websocket'], reconnection: false, auth: { userId } });
  const snaps = new Map();
  const finishes = new Map();
  let lastTop = null;
  const record = (m) => { if (m?.matchId) snaps.set(m.matchId, m); };
  socket.on('match:snapshot', record);
  socket.on('match:events', record);
  socket.on('match:finished', (m) => { record(m); if (m?.matchId) finishes.set(m.matchId, m); });
  socket.on('scores:updated', (p) => { lastTop = p?.top ?? []; });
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
    getLastTop: () => lastTop,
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
  console.log('scores drill: two humans, friendly match to completion…');
  const a = makeClient('A', `scorer-a-${runId}`);
  const b = makeClient('B', `scorer-b-${runId}`);
  await Promise.all([a.connect(), b.connect()]);

  const created = await a.emitAck('room:create', { name: 'ScorerA', targetPlayers: 2 });
  if (!created?.room?.code) fail('create failed ' + JSON.stringify(created));
  const code = created.room.code;
  const joined = await b.emitAck('room:join', { code, name: 'ScorerB' });
  if (!joined?.ok) fail('join failed ' + JSON.stringify(joined));
  const r1 = await a.emitAck('room:ready', { code, ready: true });
  const r2 = await b.emitAck('room:ready', { code, ready: true });
  if (!r1?.ok || !r2?.ok) fail('ready failed');
  const started = await a.emitAck('room:start', { code });
  if (!started?.ok) fail('start failed ' + JSON.stringify(started));
  ok('match started');

  const fin = await driveMatch([a, b], started.matchId);
  const winnerColor = fin.events?.find((e) => e.type === 'winner')?.color;
  ok(`match finished (winner ${winnerColor})`);

  // pointsByColor rides on the finished payload for both seats.
  const byColor = fin.pointsByColor ?? {};
  const winnerPts = byColor[winnerColor];
  if (!(winnerPts >= 100)) fail(`winner points missing/low: ${JSON.stringify(byColor)}`);
  ok(`winner points in payload: ${winnerPts}`);

  await sleep(400);
  const topBroadcast = a.getLastTop();
  if (!Array.isArray(topBroadcast) || topBroadcast.length === 0) fail('no scores:updated broadcast received');

  const listA = await a.emitAck('scores:list', {});
  const listB = await b.emitAck('scores:list', {});
  if (!listA?.ok || !listB?.ok) fail(`scores:list failed A=${JSON.stringify(listA)} B=${JSON.stringify(listB)}`);
  const winnerUserId = winnerColor === fin.seats?.find((s) => s.color === winnerColor)?.color
    ? fin.seats.find((s) => s.color === winnerColor)?.userId
    : null;
  const winnerList = winnerColor === 'green' || winnerColor === 'red'
    ? (fin.seats.find((s) => s.color === winnerColor)?.userId === a.userId ? listA : listB)
    : null;
  const loserList = winnerList === listA ? listB : listA;
  if (!winnerList?.me || winnerList.me.wins < 1 || winnerList.me.games < 1 || winnerList.me.points < 100) {
    fail(`winner me entry wrong: ${JSON.stringify(winnerList?.me)}`);
  }
  if (!loserList?.me || loserList.me.games < 1) fail(`loser me entry wrong: ${JSON.stringify(loserList?.me)}`);
  if (!winnerList.top?.some((e) => e.userId === winnerUserId)) fail('winner missing from top list');
  ok(`scores:list consistent — winner ${winnerList.me.points}pts/${winnerList.me.wins}W, loser ${loserList.me.points}pts — SCORES DRILL PASS`);

  a.socket.close(); b.socket.close();
  process.exit(0);
}

main().catch((e) => { console.error('SCORES DRILL ERROR', e); process.exit(2); });
