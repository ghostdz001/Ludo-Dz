# Phase 3.7 — Online Multiplayer & Social Infrastructure

**Status:** Architecture audit & proposal (Phase 3.7A). *Planning only — no backend code yet.*
Branch context: builds on merged Phase 3.5A (PR #4, `5dd1645`) + open PR #5 (3.5B/3.6).
Rule throughout: **the existing engine and all local modes stay untouched and fully working.**

---

## 1. Current architecture audit (verified in code)

### 1.1 The engine is already server-ready
`src/game/` is framework-free TypeScript — no React, no DOM, no `window`. Everything a server
needs already exists as pure functions over a serializable state object:

| Piece | Location | Server role in 3.7 |
|---|---|---|
| `createGame(inputs, startedAt)` | `engine.ts` | Build the authoritative initial `GameState` from room seats |
| `rollDice(rng)` | `engine.ts` | Server rolls with a crypto RNG (RNG is injectable) |
| `applyRoll(state, value)` | `engine.ts` | Apply/validate a roll intent |
| `legalMoves(state)` | `engine.ts` | Source of truth for legal tokens |
| `applyMove(state, tokenIndex)` | `engine.ts` | Apply/validate a move intent |
| `advanceTurn(state)` | `engine.ts` | No-moves pass / three-sixes handling |
| `matchResult(state, durationMs)` | `selectors.ts` | Final rankings/points/captures for results screen + stats |
| `GameState` | `types.ts` | Plain JSON: players, phase, diceValue, turnNumber, rankings… |

Consequence: **no engine rewrite**. The server reuses these exact functions; the client keeps
rendering whatever state the server broadcasts. Rules cannot drift between local and online.

### 1.2 What the current client controller does (and what moves server-side)
`useLudoGame` today: rolls dice locally (`rollDice(Math.random)`), animates steps, drives AI
seats with timeouts, persists local saves/stats.

| Responsibility | Local today | Online 3.7 |
|---|---|---|
| Dice outcome | client RNG | **server only** (crypto RNG) |
| Roll/move legality | engine on client | **engine on server** (client intent re-validated) |
| Turn advancement / no-move pass | controller timers | **server** (immediate or short-delay broadcast) |
| AI seats | client timeouts | server-side intents too (same engine) or room fills with bots — see §9 |
| Token/dice animation, sounds, haptics, drag-dice UI | client | stays client (visual only) |
| Game-speed pacing (3.5B) | client | stays client (animation only) |
| Wake lock / fullscreen / install prompt | client | unchanged |
| Stats & achievements | localStorage | local **and** server copy after online matches (§7) |

### 1.3 Models already in place
- `PlayerConfigInput { color, name, kind, characterId?, aiDifficulty? }` — exactly the seat
  shape a room needs. `SeatKind` human/ai already distinguishes remote seats by design.
- Characters (15), environments/themes, profile (name, wilaya, favourite colour), local stats
  + achievements (3.6A), ladder progress (3.6C) — all reusable as the online identity/avatar layer.
- Routing: hash-based screens (`ScreenId` union in `lib/types.ts`, `SCREENS` in `App.tsx`).
  Online adds `online` (lobby entry), `room` (waiting room), reuses `game`.
- PWA: precached shell, offline local play must keep working with zero network.
- Tests: Vitest (engine 30+, UI suites per phase). No backend deps exist yet.
  Node 22 / npm available for local server development.

### 1.4 Invitation-link reality check (PWA)
A shared link like `…/#/room/DZ7K92` opens the installed/web app; the hash router must parse a
room code from the URL on load and route to the join flow — supported by the current hash
routing with a small addition (no server rewrites needed). QR code *display* is trivial
(open-source QR lib or server-generated image); QR *scanning* needs camera permission +
a scanner lib — post-MVP.

---

## 2. Backend options compared

| | **A. Supabase-only** (Postgres + Auth + Realtime + Edge Functions) | **B. Cloudflare DO + Supabase** (Workers + Durable Object per room) | **C. Classic VPS** (Node + Socket.IO + Postgres + Redis) |
|---|---|---|---|
| Match authority | Edge Function per intent: load state row → run engine → save state+version → broadcast | One Durable Object per room holds state+locks in memory/SQLite storage, WebSocket direct | Node process holds rooms (Redis for scale-out) |
| Realtime transport | Realtime Broadcast + Presence channels | WebSockets to the room's DO | Socket.IO |
| Auth | Built-in (guest anonymous sign-in + email upgrade) | Supabase Auth (same client SDK) | Hand-rolled JWT |
| Ops burden | Near zero (managed) | Low (managed, but two consoles + Wrangler deploys) | Highest (updates, TLS, processes, backups) |
| Latency per move | ~150–400 ms (function + DB round-trip) — fine for turn-based Ludo | ~20–80 ms (same edge PoP) | Depends on server location |
| Cost to start | Free tier (verify limits at signup) | Free tiers exist; DO may require Workers Paid — verify | VPS ~small monthly from day one |
| Scalability ceiling | Good; Postgres row per match, presence via Realtime | Excellent per-room; natural sharding by room | Needs Redis/pub-sub discipline |
| Main risk | Edge functions are stateless — discipline needed (version check per intent) | Steeper setup; two vendors | Ops/solo-maintainer burden |
| Anti-cheat | Strong if intents validated + RLS denies client state writes | Strongest (single-writer per room) | Strong |

**Recommendation: A first, B as the scale path.**
Ship 3.7B–D on **Supabase-only** to validate on real phones fastest (one dashboard, guest auth,
RLS). Keep the intent protocol (§5) transport-neutral so the match authority can migrate to a
Durable Object per room later if latency/anti-cheat/scale demands it — clients only change the
transport adapter, never the event shapes. Redis is **not** needed at launch in either path
(Postgres state + Realtime Presence cover rooms/presence; revisit only with measured need).

> ⚠️ Account provisioning (Supabase project, optionally Cloudflare) must be done by the project
> owner in their own browser — it cannot be automated from the dev sandbox, and **no secret may
> ever be committed to git** (client anon key is public-by-design + RLS; service-role keys live
> only in server-side env).

---

## 3. Recommended architecture (Option A → B evolution)

```
┌──────────────────────────── CLIENTS (React PWA, phones) ────────────────────────────┐
│  Local modes (offline) ── unchanged engine on device                                  │
│  Online modes ── thin client: renders server state, sends intents, animates locally  │
└───────────────┬───────────────────────────────────────────────┬─────────────────────┘
                │ HTTPS (auth, rooms, results)                  │ Realtime (presence/broadcast)
                ▼                                               ▼
┌──────────────────────────── SUPABASE (managed) ─────────────────────────────────────┐
│  Auth: anonymous guest → link email later (same user id)                            │
│  Postgres: profiles · rooms · room_players · matches(state jsonb, version) ·        │
│            match_players · results · processed_intents (idempotency)                │
│  RLS: clients can read their rooms/matches; direct writes to match state DENIED     │
│  Edge Functions (authoritative intents):                                            │
│     roll-intent · move-intent · ready/start · leave · heartbeat/timeout sweep       │
│     → load state → engine (shared TS) → save state+version → broadcast event        │
└─────────────────────────────────────────────────────────────────────────────────────┘
        │  (Phase 3.7 scale-out, only if needed)
        ▼
┌─ Cloudflare Workers + Durable Object per room: same engine, single-writer room ─────┐
│  WebSocket fan-out, in-object state + storage, hibernatable connections             │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

Invariants (non-negotiable):
1. Server generates dice (`rollDice(cryptoRng)`) and is the only writer of match state.
2. Every client action is an **intent** with a client-generated UUID; server stores processed
   intent ids (unique per match) → duplicate deliveries execute exactly once.
3. Every state transition bumps a monotonic `version`; broadcasts carry it; clients ignore
   stale versions and resync from the latest snapshot after reconnect.
4. Engine code is shared verbatim (see §8) — local and online rules can never diverge.

---

## 4. Data model (Postgres) — what lives where

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id` (=auth user), `display_name`, `avatar_character_id`, `wilaya`, `favourite_color`, `locale`, timestamps | Guest rows created on anonymous sign-in; email linking upgrades the same row |
| `rooms` | `id`, `code` (6-char, unique), `host_id`, `mode` (`classic`), `target_players` 2–4, `status` (waiting/playing/finished/closed), `has_password` (v2), `created_at`, `expires_at` | Code alphabet excludes ambiguous chars (no 0/O, 1/I) |
| `room_players` | `room_id`, `user_id`, `seat` (0–3), `color`, `ready`, `connected`, `last_seen_at`, PK(room,user) | Host = earliest seat; host migration = next joined seat |
| `matches` | `id`, `room_id`, `state` (jsonb GameState), `version` int, `phase`, `current_user_id`, `started_at`, `ended_at` | **Authoritative state lives here** (and/or DO storage in path B) |
| `match_players` | `match_id`, `user_id`, `color`, `character_id`, `kind`, `finished_position` | Human seats mirror `GameState.players` |
| `match_results` | `id`, `match_id` unique, `winner_user_id`, `rankings` (jsonb), `duration_ms`, `created_at` | Written once by the finish transition (idempotent) |
| `processed_intents` | `match_id`, `intent_id`, PK(match,intent), `created_at` | Idempotency ledger, pruned with match |
| `player_stats` (server mirror) | `user_id`, `matches`, `wins`, `captures`, `best_streak`, `fastest_win_ms`, `points` | Updated transactionally from `match_results`; feeds ranks/XP in 3.7F |

**Not in Postgres:** live presence/ready flags between heartbeats (Realtime Presence ephemeral
state is enough; `room_players.connected` updated on join/leave/disconnect events only).
**Redis:** deliberately deferred. Revisit only if measured concurrent rooms exceed what
Postgres+Realtime handles comfortably — at that point Redis holds presence/rate-limit counters,
never authoritative match state.

### ER sketch
```
profiles 1─* room_players *─1 rooms 1─1 matches 1─* match_players
   │                                │          │
   └──1─1 player_stats            │          └──1─1 match_results
                                  └──* processed_intents (per match)
```

---

## 5. Realtime protocol (transport-neutral shapes)

**Client → server intents** (HTTPS to Edge Function in path A; WS message in path B):
`{ intentId: uuid, type, matchId, payload }`
- `roll_request` — server checks turn+phase, rolls, applies, broadcasts.
- `move_request { tokenIndex }` — server checks turn+phase+`legalMoves`, applies, broadcasts.
- `room_ready { ready }`, `room_leave`, `match_start_request` (host), `heartbeat` (presence refresh).

**Server → clients events** (broadcast; each carries `matchId`, `version`, `eventId`):
- `state.snapshot` — full GameState (join/reconnect/resync; also the recovery path).
- `dice.rolled { value, version }`, `token.moved { color, tokenIndex, path?, captured?, version }`,
  `turn.changed { currentUserId, phase, version }`, `match.finished { rankings, resultId, version }`.
- Lobby: `room.updated { players[], hostId, readyMap }` via Presence state + DB row changes.

Rules: clients never send dice values or resulting positions as truth (tokenIndex intent only);
server rejects wrong-turn/wrong-phase/illegal-token intents with `{ error: code }` and no state
change; duplicate `intentId` returns the original outcome without re-applying.

**Reconnection (3.7D):** client keeps `matchId + lastVersion` in localStorage; on load/reconnect
it fetches the latest snapshot (HTTP GET state or `state.snapshot` request), re-renders, and
resumes. Server keeps matches until finished + grace window; disconnect grace (default 90 s,
configurable) before forfeit policy applies (policy decision needed: forfeit vs AI takeover —
recommendation: AI takeover seat plays on, human can reclaim on return within grace).

---

## 6. API surface (proposal)

REST (Supabase PostgREST + Edge Functions):
- `POST /rooms` (create; returns code), `GET /rooms/code/:code` (join lookup), `POST /rooms/:id/join`, `POST /rooms/:id/leave`, `POST /rooms/:id/ready`, `POST /rooms/:id/start` (host)
- `POST /matches/:id/intents` (roll/move — the authoritative path)
- `GET /matches/:id/state` (snapshot for join/reconnect)
- `GET /profiles/me`, `PATCH /profiles/me`
- `GET /matches?mine=1` (history, 3.7F), `GET /leaderboard` (3.7F)

Realtime channels: `room:<roomId>` (presence + lobby broadcasts), `match:<matchId>` (game events).

---

## 7. Identity, stats, anti-cheat & security notes

- **Guest-first:** anonymous Supabase user per device; profile fields editable locally-mirrored.
  Email link later upgrades identity without losing id/stats (no forced account wall).
- **RLS as the lock:** anon/authenticated may read rooms they belong to and insert results only
  via server functions; direct INSERT/UPDATE on `matches.state` denied for clients.
- **Validation:** turn, phase, token legality re-checked by engine on server; rate-limit intents
  per user (e.g., token bucket in function/DO); room code entropy + join throttling.
- **Abuse surface MVP:** quick-phrase chat only (preset phrases), no open text; block/report in 3.7E.
- **Stats integrity:** online results written once, transactionally, from server state —
  client-reported wins are never trusted. Local stats stay device-local (unchanged).
- **Secrets:** only the public anon key ships in the PWA; service keys/Wrangler secrets are
  dashboard/env-only. `.env.example` documents names, never values.

---

## 8. Proposed repo structure (when implementation is approved)

```
src/                        ← existing app (unchanged local engine path)
  online/                   ← NEW client SDK: transports (supabase now, ws later)
    client.ts               ← intent sender + snapshot fetch + reconnect manager
    roomStore.ts            ← lobby state (presence mapping)
  screens/OnlineScreen.tsx  ← NEW: create/join room, code/link share, ready seats
docs/PHASE-3.7-ARCHITECTURE.md  (this file)
server/
  supabase/
    migrations/             ← SQL: tables + RLS policies
    functions/match-intent/ ← authoritative roll/move handler (Deno)
  shared-engine/            ← engine modules consumed by server
```
Engine sharing: `src/game/*` is pure TS (no DOM) — functions import it in **path B** directly.
For Deno Edge Functions (path A) the same files work if import specifiers use relative paths
(no bundler aliases) — verify per-file imports at implementation; fallback: copy the `src/game`
folder into `server/shared-engine/` with a CI diff-check test, or extract an npm-workspace package
later. Decision locked at 3.7A-exit review; **no engine edits** either way.

---

## 9. Milestones (refined for serverless)

| Step | Scope | Exit criteria |
|---|---|---|
| **3.7A** Audit & foundation design (this doc) | Architecture, schema, protocol, account provisioning checklist | Owner approves architecture + creates Supabase project (and optionally CF) |
| **3.7B** Rooms & lobby | Create/join by code or link, presence, ready, host mgmt, leave/kick | 4 headless/browser clients see identical lobby state |
| **3.7C** Authoritative match | Server intents via engine, broadcast snapshots/events, idempotency, results write | 2-client scripted match completes; illegal/duplicate intents rejected/no-op |
| **3.7D** Reconnection | Snapshot resync, version gaps, grace timer, refresh/close recovery, AI-takeover or forfeit policy | Kill network mid-turn → resync to exact state, no double moves |
| **3.7E** Identity & social | Guest→email linking, profiles, friends (by Player ID), invites, quick phrases | Second device resumes same identity/stats |
| **3.7F** Results & ranking | History, XP/levels/titles, server stats mirror, leaderboard (opt-in, no sensitive data) | Online win updates server stats exactly once |
| **3.7G** Hardening & beta | Load/soak, abuse tests, monitoring, real-device matrix on distinct networks | Beta with invited players on 4 different phones/networks |

Solo-player filler seats (AI joins when a human leaves the room pre-start) reuse seat plans from
3.6C patterns — rooms can start 2–4 human seats, remaining seats optionally AI (host choice).

---

## 10. Testing strategy

- **Unit (existing Vitest):** engine untouched → all current suites must stay green; new pure
  helpers in `src/online/` (intent dedupe, version-gap handling) get unit tests.
- **Integration:** local Supabase stack (CLI) or DO emulator: room lifecycle scripted with
  2–4 programmatic clients (create/join/ready/start/rolls/moves/finish) asserting one result row.
- **Failure drills:** disconnect mid-turn, refresh, duplicate intent delivery, wrong-turn intent,
  5th join to full room, bad code — the acceptance table from the 3.7 plan becomes checklist tests.
- **Device matrix (manual, owner):** 4 phones on *different* networks (Wi-Fi + mobile data),
  backgrounding the app, screen lock, PWA-installed vs browser tab.
- **Load sanity:** N concurrent rooms via scripted clients; watch function invocations/DB size
  against free-tier quotas before any paid commitment.

## 11. Risks, costs, decisions needed

| Item | Note |
|---|---|
| Owner actions required | Create Supabase project (+ optionally Cloudflare account); provide **project URL + anon key** (public) to the client env — never service keys in git |
| Cost | Start free; watch MAU/Realtime/function quotas; paid tiers are small monthly if used — confirm current pricing at signup |
| Forfeit policy | Grace 90 s → recommendation: AI takeover of the seat (match continues, human may reclaim) vs hard forfeit — **owner decision** |
| Ranking | Deliberately after 3.7D stability (per plan); disconnects must not nuke ratings |
| Open chat | Defer; quick phrases first (moderation/safety) |
| QR scanning | Defer; link/code share first (camera permission friction) |
| Sandbox limits | This environment cannot create cloud accounts or deploy; implementation happens once the owner provisions projects and shares the public client config |

## 12. Immediate next steps (approval gate)

1. Owner phone-tests PR #5 (3.5B+3.6) and merges it — 3.7 starts from a clean `main`.
2. Owner approves this architecture (or picks Option B upfront) and the forfeit policy.
3. Owner provisions Supabase (project URL + anon key; enables Auth anonymous + Realtime).
4. Only then: **3.7B** implementation (rooms/lobby) in small verified commits.

*No multiplayer functionality is claimed until tested across separate devices and networks (3.7G).*
