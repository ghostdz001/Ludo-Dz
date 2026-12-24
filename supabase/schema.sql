-- LUDO DZ — Phase 3.7F Supabase schema.
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Full walkthrough: docs/SUPABASE-SETUP.md
--
-- Design: the game server persists its whole state (rooms, matches,
-- session-token hashes) as one JSONB document in a single-row table.
-- This keeps behaviour identical to the previous JSON-file store while
-- gaining managed Postgres durability/backups. Access is possible ONLY
-- with the service_role key (server-side), because RLS is enabled with
-- no policies — the anon key gets nothing.

create table if not exists public.ludo_state (
  id         int primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.ludo_state enable row level security;
-- Intentionally NO policies: service_role bypasses RLS; anon/authenticated
-- roles have zero access. Never add a permissive policy for this table.

insert into public.ludo_state (id, data)
values (1, '{}'::jsonb)
on conflict (id) do nothing;
