/**
 * Phase 3.7D drill — persistence across a server restart.
 * Usage against a server with LUDO_DATA_FILE pointing at a temp file:
 *   1) start server;            node server/smoke-persist.mjs create   → prints CODE
 *   2) stop server; start it again (same data file);
 *   3) node server/smoke-persist.mjs join CODE                          → expects PASS
 */
import { io } from 'socket.io-client';

const URL = process.env.SMOKE_PERSIST_URL ?? 'http://localhost:4001';
function connect(userId) {
  return io(URL, { auth: { userId }, transports: ['polling', 'websocket'], reconnection: false, timeout: 8000 });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [mode, code] = process.argv.slice(2);
  if (mode === 'create') {
    const a = connect('persist-a');
    await new Promise((res, rej) => { a.once('connect', res); a.once('connect_error', rej); });
    const created = await a.timeout(5000).emitWithAck('room:create', {
      name: 'PersistHost',
      characterId: 'fares-alger',
      targetPlayers: 2,
    });
    if (!created.ok) throw new Error(`create failed ${JSON.stringify(created)}`);
    await sleep(700); // let the debounced persist flush
    console.log(`CODE ${created.room.code}`);
    a.disconnect();
    process.exit(0);
  }
  if (mode === 'join') {
    if (!code) throw new Error('usage: join CODE');
    const b = connect('persist-b');
    await new Promise((res, rej) => { b.once('connect', res); b.once('connect_error', rej); });
    const ack = await b.timeout(5000).emitWithAck('room:join', {
      code,
      name: 'PersistGuest',
      characterId: 'amira-annaba',
    });
    if (ack.ok && ack.room?.code === code && ack.room.seats.length === 2) {
      console.log('  PASS room survived restart and accepted a join');
      console.log('PERSIST DRILL PASS');
      b.disconnect();
      process.exit(0);
    }
    console.log(`  FAIL join after restart: ${JSON.stringify(ack)}`);
    console.log('PERSIST DRILL FAIL');
    b.disconnect();
    process.exit(1);
  }
  throw new Error('mode must be create|join');
}

main().catch((e) => {
  console.error('PERSIST DRILL ERROR', e);
  process.exit(2);
});
