import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Phase 3.7F — persistence store (Supabase REST + JSON-file fallback).
 * Network is fully stubbed: we assert the exact PostgREST requests the
 * store makes, plus file round-trip and fallback behaviour. The live
 * end-to-end Supabase-path drill uses server/fake-postgrest.mjs.
 */

const ENV_KEYS = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'LUDO_DATA_FILE'] as const;
const savedEnv = new Map<string, string | undefined>();

function clearEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

beforeEach(() => {
  for (const key of ENV_KEYS) savedEnv.set(key, process.env[key]);
  clearEnv();
  vi.unstubAllGlobals();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.unstubAllGlobals();
});

async function loadStore() {
  return import('../../server/store.ts');
}

const SAMPLE = {
  matchCounter: 3,
  rooms: [{ code: 'ABC123', seats: [] }],
  matches: [{ id: 'm-ABC123-1', version: 4 }],
  tokens: { 'user-1': 'hash-abc' },
  scores: {},
};

describe('Phase 3.7F — store backend selection', () => {
  it('defaults to the file backend without Supabase env', async () => {
    const store = await loadStore();
    expect(store.supabaseConfig()).toBeNull();
    expect(store.storeBackend()).toBe('file');
  });

  it('selects supabase when URL + service key are present', async () => {
    process.env.SUPABASE_URL = 'https://proj.supabase.co/';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
    const store = await loadStore();
    expect(store.supabaseConfig()).toEqual({ url: 'https://proj.supabase.co', key: 'service-key' });
    expect(store.storeBackend()).toBe('supabase');
  });
});

describe('Phase 3.7F — file backend', () => {
  it('round-trips state and rotates a .bak copy', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ludo-store-'));
    try {
      process.env.LUDO_DATA_FILE = path.join(dir, 'data.json');
      const store = await loadStore();
      await store.saveState(SAMPLE);
      expect(existsSync(path.join(dir, 'data.json'))).toBe(true);
      const loaded = await store.loadState();
      expect(loaded).toEqual(SAMPLE);
      await store.saveState({ ...SAMPLE, matchCounter: 4 });
      expect(existsSync(path.join(dir, 'data.json.bak'))).toBe(true);
      const loaded2 = await store.loadState();
      expect(loaded2?.matchCounter).toBe(4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Phase 3.7F — supabase REST shaping', () => {
  function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url, init) as never;
    });
    vi.stubGlobal('fetch', fetchMock);
    return { calls, fetchMock };
  }

  it('saveState upserts the single-row document with service headers', async () => {
    process.env.SUPABASE_URL = 'https://proj.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
    const { calls } = stubFetch(() => ({ ok: true, status: 201, json: async () => [] }));
    const store = await loadStore();
    await store.saveState(SAMPLE);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://proj.supabase.co/rest/v1/ludo_state?on_conflict=id');
    expect(calls[0].init?.method).toBe('POST');
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe('service-key');
    expect(headers.Authorization).toBe('Bearer service-key');
    expect(headers.Prefer).toContain('merge-duplicates');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual([{ id: 1, data: SAMPLE }]);
  });

  it('loadState reads the row document', async () => {
    process.env.SUPABASE_URL = 'https://proj.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
    stubFetch(() => ({ ok: true, status: 200, json: async () => [{ data: SAMPLE }] }));
    const store = await loadStore();
    const loaded = await store.loadState();
    expect(loaded).toEqual(SAMPLE);
  });

  it('falls back to the local file when Supabase is unreachable', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ludo-store-'));
    try {
      process.env.LUDO_DATA_FILE = path.join(dir, 'data.json');
      const store = await loadStore();
      await store.saveState(SAMPLE); // file backend (no supabase env yet)
      process.env.SUPABASE_URL = 'https://proj.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
      stubFetch(() => {
        throw new Error('network down');
      });
      const loaded = await store.loadState();
      expect(loaded).toEqual(SAMPLE);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('first boot imports the local file when the table is empty', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ludo-store-'));
    try {
      process.env.LUDO_DATA_FILE = path.join(dir, 'data.json');
      const store = await loadStore();
      await store.saveState(SAMPLE);
      process.env.SUPABASE_URL = 'https://proj.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
      const posts: string[] = [];
      stubFetch((url, init) => {
        if (init?.method === 'POST') posts.push(url);
        return { ok: true, status: 200, json: async () => [] };
      });
      const loaded = await store.loadState();
      expect(loaded).toEqual(SAMPLE);
      // The import upsert is fired in the background.
      await vi.waitFor(() => expect(posts.length).toBeGreaterThan(0));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
