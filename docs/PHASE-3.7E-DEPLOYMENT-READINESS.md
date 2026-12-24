# Phase 3.7E — Public Deployment Readiness & Production Security Audit

> **Status: audit + plan only. Nothing was deployed, no infrastructure was
> created, and PR #6 was not merged.** Public deployment happens only after
> explicit owner approval, following the beta checklist in §8.
> (Prompt adjustments vs. the original 3.7E brief: (1) this phase ends at
> audit + plan + small safe code fixes — no hosting/DNS/secrets actions;
> (2) "deployment success" may only ever be claimed after testing the real
> public URL + WebSocket path.)

Scope audited: the full PR #6 diff against `main` (Phase 3.7D, commit
`38db3d5`) — `server/server.ts`, `server/smoke*.mjs`, the client transports
(`transport.ts`, `socketTransport.ts`, `localTransport.ts`), screens and
tests. The pure game engine was **not** changed (`git diff origin/main` over
`src/game/{engine,ai,types,selectors,constants,board}.ts` = 0 lines).

---

## 1. PR #6 review report

### What was reviewed
- Persistent storage (`server/data.json`): write atomicity, concurrency,
  torn-write/corruption behaviour, restart recovery, room/match restoration.
- Reconnection & AI takeover lifecycle, returning players, spectator access.
- Chat validation and rate limits; WebSocket payload validation; handler
  failure modes (can one bad packet crash the process?).
- Authentication/identity, room-code guessability, CORS, secret exposure.
- Existing tests: 136 unit/component tests + three server drills
  (`smoke.mjs`, `smoke-grace.mjs`, `smoke-persist.mjs`).

### Critical defects found — all fixed in this phase (still on PR #6's branch, unmerged)
1. **Identity was unauthenticated.** Any client could connect with any
   `userId` from the handshake and fully impersonate a seated player
   (join/resync/take their seat). **Fix:** server-issued session tokens.
   First contact for a `userId` issues a random 24-byte token via
   `auth:issued`; the client persists it (`localStorage`) and presents it on
   every later connection. Only `sha256(token)` is stored (persisted).
   Wrong/missing token for a known `userId` → immediate disconnect.
   Verified by smoke drill `impersonator without token disconnected`.
2. **A malformed payload could crash the process.** Handlers trusted types
   (`payload.name.trim()` on a number throws; the exception propagated out
   of the Socket.IO handler). **Fix:** every handler now runs through a
   `safeOn` wrapper (try/catch → `{ok:false,error:'bad-request'}` ack +
   server log), plus explicit sanitizers for `name`/`characterId`.
   Verified by smoke drill `malformed create sanitized without crash`.
3. **No rate limiting anywhere.** Chat could be flooded; room codes could
   be brute-forced through `room:join`/`match:spectate` failures; intents
   could be spammed. **Fix:** token-bucket limiter (chat 8 burst / 2 s⁻¹,
   turn-owner intents 60 burst / 20 s⁻¹), and per-socket join-failure
   throttling (5 failures in 60 s → 30 s lockout).
   Verified by smoke drill `chat flood rate-limited`.
4. **CORS was wide open** (`origin: '*'`) with no warning.
   **Fix:** `LUDO_ALLOWED_ORIGINS` env (comma list); a loud boot warning
   prints while `*` is in effect. `/healthz` endpoint added for platform
   health checks.
5. **Persistence had no backup copy.** A torn write (power loss mid-rename
   window) could leave only a corrupt file. **Fix:** writes now `fsync`
   before rename, rotate the previous good file to `data.json.bak`, and
   loading falls back to `.bak` when the main file is unreadable.

### Non-critical observations (documented, deferred)
- **Single-process assumption.** The in-memory Maps + JSON file are only
  safe with exactly one server process. Two instances sharing one data
  file will corrupt/overwrite each other. Must be enforced in hosting
  (§3) or replaced by a real database (§2).
- **Session-token bootstrap race.** The first claimant of a fresh
  `userId` receives its token. Real accounts (sign-in) remain the proper
  fix later; tokens stop casual impersonation, not a determined
  first-claim attack. `userId`s are random UUIDs in the client, so the
  practical risk today is low.
- **Spectator access = code possession.** Anyone holding a room code can
  watch a live match (by design — codes are capabilities). If privacy
  matters later, add per-room "allow spectators" toggle.
- **Chat is in-memory only** (last 120/room). After a server restart the
  log is empty while rooms/matches survive. Acceptable for beta; persist
  alongside if needed.
- **No metrics/logging pipeline.** Server logs go to stdout (fine for
  container platforms that capture them); no structured logs, error
  tracking, or alerting yet (§3).
- **Persisted `processed` intents are capped** at the last 1000 per match —
  a replay older than that would be re-applied if the client resends it;
  monotonic `version` + turn checks make real harm unlikely.
- **No TLS termination in-repo** (expected — platforms terminate TLS;
  see §3). Client assumes same-origin `/socket.io` via the Vite proxy in
  dev; production needs the reverse-proxy/strip-prefix wiring documented
  in §7.

## 2. Persistence & scalability assessment

Current implementation (`persistNow`/`loadPersisted` in `server/server.ts`):
- **Atomic?** Yes for the write itself: serialize → write `data.json.tmp`
  → `fsync` → rename over `data.json`. Readers never see a partial file.
- **Concurrent writes?** Writes are debounced (200 ms) through a single
  timer in one process, so in-process writes cannot interleave.
- **Interrupted writes?** A crash mid-write leaves either the old
  `data.json` or a stray `.tmp`; the previous file is also kept as
  `data.json.bak`, and boot falls back to it. Corruption risk is low for
  a single process; it becomes real only with multiple writers.
- **Multiple instances?** **Not supported.** Two processes sharing the
  file will lose updates and can corrupt each other's rotations.
- **Restart during a match?** Verified end-to-end (persistence drill):
  rooms/matches restore, seats come back disconnected, matches re-arm
  their timers; humans rejoin by code and resync; the AI-takeover grace
  clock restarts from boot.
- **Backups?** Only the rolling `.bak`. No point-in-time/off-site backup.

**Honest verdict:** JSON-file persistence is a solid single-instance
beta store — it is **not** production-scalable (no horizontal scaling,
no multi-writer safety, single-disk durability, whole-state rewrites).

**Migration recommendation:** move room/match/token state to
**PostgreSQL** (managed) behind the same `persistNow/loadPersisted`
seam, or — if we later adopt the Cloudflare path (§3) — to Durable
Objects storage. Postgres is the safer default: one `state` JSONB row
per room/match (the current serialization maps 1:1), advisory locking is
unnecessary if a single writer process is kept, and managed PITR
backups come free. Supabase provides managed Postgres whose free tier
(500 MB database, 2 projects, no automatic backups, 7-day inactivity
pause) suits a beta but not an unmonitored public launch
[1](https://supabase.com/docs/guides/platform/billing-on-supabase).

## 3. Recommended public deployment architecture

```
                 ┌───────────────────────────────┐
  Players ──────▶│  CDN / static hosting          │  React+Vite build (dist/)
  (HTTPS/WSS)    │  (immutable assets, SPA shell) │
                 └──────────────┬────────────────┘
                                │ /socket.io (wss)
                 ┌──────────────▼────────────────┐
                 │  Game server (ONE instance)   │  server/server.ts
                 │  Node + Socket.IO, /healthz   │  LUDO_ALLOWED_ORIGINS
                 └──────────────┬────────────────┘
                                │ (beta: JSON file on volume)
                                │ (public: PostgreSQL)
                 ┌──────────────▼────────────────┐
                 │  Persistent storage           │  Fly Volume / managed PG
                 └───────────────────────────────┘
```

- **Frontend:** static build on any CDN host (Cloudflare Pages, Netlify,
  Vercel) or served by the same machine. The client connects to
  same-origin `/socket.io` today; in production either (a) serve the
  frontend and backend from one origin, or (b) set a `VITE_SERVER_URL`
  and allow that origin via `LUDO_ALLOWED_ORIGINS`. Option (a) matches
  the current code with zero client changes.
- **Backend:** **exactly one instance** while state is file-backed.
  Recommended host: **Fly.io** (always-on Machine + Volume; WebSocket-
  friendly, no idle spin-down surprises) — smallest shared-cpu Machine
  ≈ $2.19–3.69/mo plus volumes $0.15/GB/mo [1](https://fly.io/docs/about/pricing/).
  Alternatives: a small **Hetzner VPS** (~€4–5/mo class) running the
  server under PM2/systemd behind Caddy (automatic HTTPS) — cheapest and
  fully under our control; **Railway/Render** work for stateless tiers
  but their default filesystems are ephemeral — do **not** deploy the
  JSON-backed server there unless a persistent disk is attached and the
  single-instance rule is enforced.
- **TLS/WSS:** Fly/Caddy terminate TLS; Socket.IO then runs `wss://`
  transparently. Confirm the platform preserves WebSocket upgrades
  (all three above do).
- **Health checks:** `GET /healthz` (added in this phase) — wire it as
  the platform health check; alert on non-200.
- **Logging/monitoring (beta-minimum):** platform log drain to stdout
  (already structured `console.*` lines), uptime ping on `/healthz`,
  and an error tracker (e.g. Sentry free tier) on the client. Add
  server-side counters later (rooms, matches, auth rejections).
- **Future Cloudflare Durable Objects + Supabase fit:** compatible in
  concept, **not** a drop-in. The current server assumes one Node
  process owning all state + timers (AI steps, grace clocks). On
  Cloudflare that maps to one Durable Object per room (state + alarms
  for timers) with Supabase Postgres for cross-room data — a rewrite of
  the transport layer, reusing the pure engine and the wire protocol
  unchanged. Worth it only if we outgrow a single $3–6/mo instance.

## 4. Production security checklist

Implemented in this phase:
- [x] Session tokens (impersonation resistance), hashes only at rest.
- [x] Malformed-payload crash resistance (`safeOn` + sanitizers).
- [x] Chat rate limit + 280-char/control-char sanitization (existed).
- [x] Intent dedupe (UUID), turn/phase/legality server validation (existed).
- [x] Join/spectate failure throttling (code-guessing brake).
- [x] CORS allow-list via env + boot warning; `/healthz`.
- [x] No secrets in frontend code (the only client-held secret is the
      player's own session token, in their own browser storage).

Still required before public beta (owner/architecture decisions):
- [ ] Set `LUDO_ALLOWED_ORIGINS` to the real frontend origin(s).
- [ ] Real user accounts or at least signed, expiring sessions
      (removes the first-claim race in §1).
- [ ] Per-room spectator toggle if watching-by-code is too open.
- [ ] Abuse reporting/kick for chat; profanity filtering is a policy call.
- [ ] Backups beyond `.bak` (platform snapshots or PG PITR).
- [ ] Decide log retention + PII policy (userIds/names are stored in
      `data.json`; treat that file as sensitive, back it up encrypted).

Residual risks even after the above: room codes remain the only access
factor for joining as a *new* seat; a leaked code = a leaked seat until
auth/session work lands. Codes are 6 chars from a 32-symbol alphabet
(~10⁹ space) plus throttling — adequate for beta among friends.

## 5. Real-device beta test plan (to execute after approval — not run here)

No real-device/network testing was performed in this phase (no devices
or public URL exist in this environment). After deployment approval:

1. Two players, different networks/phones: create → share code → ready →
   play a full match; verify dice/moves/chat sync both ways.
2. Four players, different networks: full 4-seat match incl. bot fill off.
3. Spectator: third device watches by code mid-match; confirm live
   updates + chat, no player controls.
4. Chat between devices (lobby + in-match), incl. Arabic RTL text.
5. Temporary internet loss on one phone (airplane mode 30 s): reconnect
   resumes the same turn; no duplicate moves.
6. Browser refresh mid-match: resync restores exact state/version.
7. Server restart mid-match (platform redeploy): room/match restored,
   players rejoin by code, grace/takeover behaves.
8. Reconnection after AI takeover: stay offline past grace, confirm AI
   played the turn and chat announced it; reconnect and regain control.
9. Match completion: result screen identical on all devices; stats saved.
10. Host leaves mid-lobby: host migration keeps the room startable.

## 6. Environment variables checklist

| Variable | Required | Purpose / notes |
|---|---|---|
| `PORT` | prod | Listen port (platform-assigned on Fly/Railway/Render). |
| `LUDO_ALLOWED_ORIGINS` | **prod** | Comma-separated frontend origins; `*` warns loudly. |
| `LUDO_DATA_FILE` | prod | Path on the persistent volume (e.g. `/data/data.json`). |
| `LUDO_GRACE_MS` | optional | Disconnect grace before AI takeover (default 120000). |
| `NODE_ENV=production` | prod | Platform convention; keep stdout logs (no secrets in them). |
| `VITE_SERVER_URL` | only if split-origin | Client Socket.IO target; prefer same-origin (§3a). |

Never commit real values; `.env*` is already gitignored. The data file
contains session-token hashes and player names — protect like a secret.

## 7. Deployment instructions (for the approved deployment step — NOT executed)

1. Provision one always-on machine with a persistent volume (Fly.io
   Machine + Volume, or Hetzner VPS + Caddy). Mount the volume at a
   fixed path; set `LUDO_DATA_FILE` there. **Run exactly one instance.**
2. Build the frontend (`npm run build`) and serve `dist/` from the same
   origin (Caddy/Vite preview prod config, or a CDN pointing `/socket.io`
   at the machine). Same-origin avoids CORS entirely.
3. Install deps (`npm ci`), start the server (`npm run server`, or PM2/
   systemd unit named `ludo-dz`), set `LUDO_ALLOWED_ORIGINS` if ever
   split-origin.
4. Verify: `curl https://<domain>/healthz` → `{ok:true,...}`; open the
   site from a phone on mobile data, create a room, join from a second
   device, play one full match; run §5 items 1–3 at minimum.
5. Only then announce the beta. Keep the §5 checklist as the gate.

## 8. Public beta checklist (go/no-go)

- [ ] §2 decision made: JSON-on-volume beta accepted **or** Postgres done.
- [ ] §4 pre-beta items checked (origins, backups, account/session call).
- [ ] §5 items executed on real devices/networks (record results here).
- [ ] Rollback plan known: redeploy previous build; data file format is
      additive-only within a phase (old builds ignore new fields).
- [ ] Owner approval recorded before any public URL is shared.

## 9. Estimated costs & free-tier limits (checked Dec 2026 — re-verify before paying)

- **Fly.io:** no free tier; shared-cpu-1x 256 MB ≈ $2.19/mo, 512 MB
  ≈ $3.69/mo (US regions; billed per second), Volumes $0.15/GB/mo
  [1](https://fly.io/docs/about/pricing/). A beta (1× 512 MB + 1 GB volume)
  ≈ **$4/mo**.
- **Hetzner VPS class:** roughly €4–6/mo for a small shared vCPU box —
  cheapest credible option, more ops work (updates, TLS via Caddy).
- **Supabase (future Postgres):** free tier = 500 MB DB/project, 5 GB
  egress, 2 projects, **no backups, pauses after 7 days idle**
  [1](https://supabase.com/docs/guides/platform/billing-on-supabase) —
  fine for demos, risky for an unmonitored public beta; Pro removes the
  pause/backup gaps.
- **Static frontend:** Cloudflare Pages/Netlify free tiers are ample.
- **Not recommended for this server as-is:** ephemeral-filesystem hosts
  (default Railway/Render without a persistent disk, most serverless
  tiers) — state would silently vanish on redeploy/restart.

## Appendix — what changed in this phase (3.7E, on PR #6's branch)

- `server/server.ts`: session-token auth gate; `safeOn` handler wrapper;
  payload sanitizers; token-bucket rate limits (chat/intents);
  join-failure throttling; `LUDO_ALLOWED_ORIGINS`; `/healthz`;
  fsync + `.bak` rotation + boot fallback; tokens persisted (hashed).
- `src/online/socketTransport.ts`: persist `auth:issued` token per
  userId and present it on reconnects.
- `server/smoke.mjs`: drills for impersonation rejection, chat flood
  limiting, malformed-payload tolerance, `/healthz`; run-unique userIds.
- Verified: typecheck clean; **136/136** tests; full smoke PASS
  (incl. all 3.7E drills); grace drill PASS; persistence behaviour
  unchanged (restores + `.bak` fallback); build precache 20 (787 KiB);
  engine diff vs `origin/main` = 0 lines. **No deployment performed;
  PR #6 left open and unmerged.**
