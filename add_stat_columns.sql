-- Run this in the Supabase Dashboard: SQL Editor -> New query -> paste -> Run
-- Adds the per-run stat columns + lifetime totals the game now saves.
-- Safe to run multiple times (if not exists).

alter table public.leaderboard
  add column if not exists coins       bigint not null default 0,
  add column if not exists skatehits  bigint not null default 0,
  add column if not exists total_score  bigint not null default 0,
  add column if not exists total_coins  bigint not null default 0,
  add column if not exists total_hits   bigint not null default 0;

-- Backfill any pre-existing rows (default 0 covers new rows; this is harmless).
update public.leaderboard set coins = 0 where coins is null;
update public.leaderboard set skatehits = 0 where skatehits is null;
update public.leaderboard set total_score = 0 where total_score is null;
update public.leaderboard set total_coins = 0 where total_coins is null;
update public.leaderboard set total_hits  = 0 where total_hits  is null;
