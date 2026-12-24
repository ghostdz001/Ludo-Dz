/**
 * Test fixture mimicking the slice of Supabase PostgREST that
 * server/store.ts uses — lets us verify the Supabase persistence path
 * end-to-end without a real project (no network secrets in CI).
 *
 *   FAKE_PORT=4010 FAKE_DB_FILE=/tmp/fake-db.json node server/fake-postgrest.mjs
 *
 * Endpoints:
 *   GET  /rest/v1/ludo_state?select=data&id=eq.1   → [row] | []
 *   POST /rest/v1/ludo_state?on_conflict=id        → upsert {id,data}
 *   GET  /__stats                                  → { saves, hasRow }
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const PORT = Number(process.env.FAKE_PORT ?? 4010);
const FILE = process.env.FAKE_DB_FILE ?? '/tmp/ludo-fake-postgrest.json';

let row = null;
let saves = 0;
try {
  if (existsSync(FILE)) {
    const parsed = JSON.parse(readFileSync(FILE, 'utf-8'));
    row = parsed.row ?? null;
    saves = Number(parsed.saves ?? 0);
  }
} catch {
  row = null;
}

function persist() {
  try {
    writeFileSync(FILE, JSON.stringify({ row, saves }));
  } catch {
    /* fixture only */
  }
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const json = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  if (url.pathname === '/__stats') return json(200, { saves, hasRow: row !== null });
  if (url.pathname !== '/rest/v1/ludo_state') return json(404, { message: 'not found' });
  if (req.method === 'GET') return json(200, row ? [row] : []);
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
        const incoming = Array.isArray(body) ? body[0] : null;
        if (incoming && typeof incoming === 'object' && 'data' in incoming) {
          row = { id: 1, data: incoming.data };
          saves += 1;
          persist();
          return json(201, undefined);
        }
        return json(400, { message: 'bad body' });
      } catch {
        return json(400, { message: 'invalid json' });
      }
    });
    return undefined;
  }
  return json(405, { message: 'method not allowed' });
});

server.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[fake-postgrest] listening on :${PORT} (db file: ${FILE})`);
});
