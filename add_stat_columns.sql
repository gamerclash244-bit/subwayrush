-- Run this in the Supabase Dashboard: SQL Editor -> New query -> paste -> Run
-- Adds the coins + skatehits columns the game now saves. Existing rows get 0.

alter table public.leaderboard
  add column if not exists coins     bigint not null default 0,
  add column if not exists skatehits bigint not null default 0;

-- Backfill any pre-existing rows (default 0 covers new rows; this is harmless).
update public.leaderboard set coins = 0 where coins is null;
update public.leaderboard set skatehits = 0 where skatehits is null;
