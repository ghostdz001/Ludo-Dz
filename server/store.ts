/**
 * LUDO DZ — Phase 3.7F persistence store.
 *
 * One seam, two backends:
 * - `supabase` (preferred in production): a single-row JSONB document
 *   in Postgres via PostgREST (`public.ludo_state`), using only
 *   `fetch` — no driver dependency. Requires SUPABASE_URL and
 *   SUPABASE_SERVICE_ROLE_KEY in the *server* environment. The service
 *   key never reaches the browser (see docs/SUPABASE-SETUP.md).
 * - `file` (default / fallback): the Phase 3.7D JSON file with fsync +
 *   `.bak` rotation (`LUDO_DATA_FILE`, default `server/data.json`).
 *
 * If Supabase is configured but unreachable/empty at boot, loading
 * transparently falls back to the local file (first-boot import of any
 * existing `data.json` into Supabase happens automatically).
 *
 * The persisted shape mirrors the in-memory server state exactly:
 * rooms, matches, match counter and session-token hashes.
 */
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

// Auto-load a local `.env` (repo root) when present — Node >= 20.12.
// Real environment variables (hosting) always win: loadEnvFile never
// overrides values that are already set. Guarded: older Node or a
// missing file simply keeps the previous behaviour.
try {
  (process as { loadEnvFile?: () => void }).loadEnvFile?.();
} catch {
  /* no .env file (or unsupported Node): rely on process env */
}
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Phase 3.7L: per-player online season totals. */
export interface ScoreEntry {
  name: string;
  points: number;
  wins: number;
  games: number;
  /** Phase 3.7M: spendable wallet (wagers), separate from ranking points. */
  wallet: number;
  updatedAt: number;
}

export interface PersistedData {
  matchCounter: number;
  rooms: unknown[];
  matches: unknown[];
  tokens: Record<string, string>;
  scores: Record<string, ScoreEntry>;
}

export type StoreBackend = 'supabase' | 'file';

const TABLE = 'ludo_state';
const ROW_ID = 1;

export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export function storeBackend(): StoreBackend {
  return supabaseConfig() ? 'supabase' : 'file';
}

function dataFilePath(): string {
  return process.env.LUDO_DATA_FILE
    ? path.resolve(process.env.LUDO_DATA_FILE)
    : path.join(path.dirname(fileURLToPath(import.meta.url)), 'data.json');
}

function normalize(raw: unknown): PersistedData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<PersistedData>;
  const rooms = Array.isArray(data.rooms) ? data.rooms : [];
  const matches = Array.isArray(data.matches) ? data.matches : [];
  if (rooms.length === 0 && matches.length === 0 && !data.matchCounter && !data.scores) return null;
  return {
    matchCounter: Number(data.matchCounter ?? 0),
    rooms,
    matches,
    tokens:
      data.tokens && typeof data.tokens === 'object' && !Array.isArray(data.tokens)
        ? (data.tokens as Record<string, string>)
        : {},
    scores:
      data.scores && typeof data.scores === 'object' && !Array.isArray(data.scores)
        ? (data.scores as Record<string, ScoreEntry>)
        : {},
  };
}

/* ------------------------------------------------------------------ */
/* File backend                                                        */
/* ------------------------------------------------------------------ */

function saveToFile(data: PersistedData): void {
  const file = dataFilePath();
  const tmp = `${file}.tmp`;
  const fd = openSync(tmp, 'w');
  try {
    writeFileSync(fd, JSON.stringify(data));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  // Keep the previous good file as .bak so a torn write can never
  // destroy the last consistent state.
  try {
    if (existsSync(file)) renameSync(file, `${file}.bak`);
  } catch {
    /* rotation is best-effort */
  }
  renameSync(tmp, file);
}

function loadFromFile(): PersistedData | null {
  const parseFile = (file: string): unknown | null => {
    try {
      return JSON.parse(readFileSync(file, 'utf-8'));
    } catch {
      return null;
    }
  };
  const file = dataFilePath();
  return normalize(parseFile(file) ?? parseFile(`${file}.bak`));
}

/* ------------------------------------------------------------------ */
/* Supabase (PostgREST) backend                                        */
/* ------------------------------------------------------------------ */

function supabaseHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
}

async function loadFromSupabase(cfg: { url: string; key: string }): Promise<PersistedData | null> {
  const res = await fetch(`${cfg.url}/rest/v1/${TABLE}?select=data&id=eq.${ROW_ID}`, {
    headers: supabaseHeaders(cfg.key),
  });
  if (!res.ok) throw new Error(`supabase load failed: HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{ data?: unknown }> | null;
  const row = Array.isArray(rows) ? rows[0] : null;
  return row ? normalize(row.data) : null;
}

async function saveToSupabase(cfg: { url: string; key: string }, data: PersistedData): Promise<void> {
  const res = await fetch(`${cfg.url}/rest/v1/${TABLE}?on_conflict=id`, {
    method: 'POST',
    headers: { ...supabaseHeaders(cfg.key), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ id: ROW_ID, data }]),
  });
  if (!res.ok) throw new Error(`supabase save failed: HTTP ${res.status}`);
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export async function loadState(): Promise<PersistedData | null> {
  const cfg = supabaseConfig();
  if (!cfg) return loadFromFile();
  try {
    const fromDb = await loadFromSupabase(cfg);
    if (fromDb) return fromDb;
    // First boot with Supabase configured: import any local file state.
    const local = loadFromFile();
    if (local) {
      void saveState(local).catch(() => undefined);
      return local;
    }
    return null;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[ludo-dz store] Supabase load failed, falling back to local file:', err);
    return loadFromFile();
  }
}

let saveInFlight: Promise<void> | null = null;
let saveQueued: PersistedData | null = null;

export async function saveState(data: PersistedData): Promise<void> {
  const cfg = supabaseConfig();
  if (!cfg) {
    saveToFile(data);
    return;
  }
  if (saveInFlight) {
    saveQueued = data;
    return saveInFlight;
  }
  saveInFlight = (async () => {
    try {
      let current: PersistedData | null = data;
      while (current) {
        await saveToSupabase(cfg, current);
        current = saveQueued;
        saveQueued = null;
      }
    } finally {
      saveInFlight = null;
    }
  })();
  return saveInFlight;
}
