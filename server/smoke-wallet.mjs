// Phase 3.8 drill: wallet:spend deducts online coins server-side
// (shop purchases), rejects overdrafts, and scores:list reflects it.
// Usage:
//   LUDO_DATA_FILE=/tmp/ludo-wallet.json PORT=4004 npm run server
//   SMOKE_WALLET_URL=http://localhost:4004 node server/smoke-wallet.mjs
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_WALLET_URL || 'http://localhost:4004';
const runId = Date.now().toString(36);
const fail = (m) => { throw new Error(m); };
const ok = (m) => console.log('  PASS', m);

async function main() {
  console.log('wallet drill: spend 100 -> 900, overdraft rejected, spend to 0…');
  const socket = io(URL, {
    transports: ['websocket'],
    reconnection: false,
    auth: { userId: `spender-${runId}` },
  });
  const emitAck = (event, payload) =>
    new Promise((resolve) => {
      socket.timeout(6000).emit(event, payload, (err, res) => resolve(err ? { error: 'timeout' } : res));
    });
  await new Promise((r) => socket.on('connect', r));

  const s1 = await emitAck('wallet:spend', { amount: 100, name: 'Spender' });
  if (!s1?.ok || s1.wallet !== 900) fail(`spend 100 wrong: ${JSON.stringify(s1)}`);
  ok('spend 100 -> wallet 900 (welcome grant)');

  const s2 = await emitAck('wallet:spend', { amount: 99999 });
  if (s2?.ok || s2?.error !== 'insufficient' || s2.wallet !== 900) {
    fail(`overdraft not rejected: ${JSON.stringify(s2)}`);
  }
  ok('overdraft rejected, wallet untouched');

  const s3 = await emitAck('wallet:spend', { amount: 900 });
  if (!s3?.ok || s3.wallet !== 0) fail(`spend 900 wrong: ${JSON.stringify(s3)}`);
  ok('spend 900 -> wallet 0');

  const list = await emitAck('scores:list', {});
  if (!list?.ok || list.me?.wallet !== 0) fail(`scores:list wallet wrong: ${JSON.stringify(list?.me)}`);
  ok('scores:list consistent — WALLET DRILL PASS');

  socket.close();
  process.exit(0);
}

main().catch((e) => { console.error('WALLET DRILL ERROR', e); process.exit(2); });
