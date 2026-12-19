-- The Underground — Supabase Leaderboard Schema (Phase 2 + Phase 3 Google-ready)
-- Run this once in Supabase Dashboard -> SQL Editor.

create table if not exists public.ranking_scores (
  id uuid primary key,
  device_id text not null check (char_length(device_id) between 8 and 128),
  user_id uuid null references auth.users(id) on delete set null,
  tag text not null check (
    char_length(btrim(tag)) between 1 and 5
    and tag ~ '^[A-Z0-9.\- ]{1,5}$'
  ),
  score integer not null check (score > 0 and score <= 5000000),
  character_id text not null check (
    character_id in ('nacho_cheese', 'ken_burgees', 'slot_3', 'slot_4')
  ),
  stage text not null check (
    stage in ('ST-1', 'ST-2', 'ST-3', 'ST-4', 'CLEAR')
  ),
  created_at timestamptz not null default now()
);

-- Fast Top N global leaderboard queries (score DESC, earliest record wins ties)
create index if not exists ranking_scores_top_idx
  on public.ranking_scores (score desc, created_at asc);

-- Fast per-device & future Google account lookups/migration
create index if not exists ranking_scores_device_idx
  on public.ranking_scores (device_id, score desc);

create index if not exists ranking_scores_user_idx
  on public.ranking_scores (user_id, score desc)
  where user_id is not null;

alter table public.ranking_scores enable row level security;

-- Everyone can view the global leaderboard
drop policy if exists "Public can read ranking scores" on public.ranking_scores;
create policy "Public can read ranking scores"
  on public.ranking_scores
  for select
  to anon, authenticated
  using (true);

-- Anyone can submit a valid score; signed-in users can only attach their own auth.uid()
drop policy if exists "Public can insert own ranking scores" on public.ranking_scores;
create policy "Public can insert own ranking scores"
  on public.ranking_scores
  for insert
  to anon, authenticated
  with check (
    user_id is null
    or user_id = auth.uid()
  );

-- Explicit table privileges for PostgREST roles
grant usage on schema public to anon, authenticated;
grant select, insert on public.ranking_scores to anon, authenticated;
