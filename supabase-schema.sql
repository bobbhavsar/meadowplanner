-- Meadow Planner — Supabase table for automatic sync.
-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- Each signed-in user can read and write only their own row.

create table if not exists public.meadow_planner (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  device text not null default ''
);

alter table public.meadow_planner enable row level security;

-- Signed-out visitors get nothing.
revoke all on table public.meadow_planner from anon;
grant select, insert, update, delete on table public.meadow_planner to authenticated;

drop policy if exists "Users read their own planner" on public.meadow_planner;
create policy "Users read their own planner"
on public.meadow_planner for select
to authenticated
using ( (select auth.uid()) = user_id );

drop policy if exists "Users create their own planner" on public.meadow_planner;
create policy "Users create their own planner"
on public.meadow_planner for insert
to authenticated
with check ( (select auth.uid()) = user_id );

drop policy if exists "Users update their own planner" on public.meadow_planner;
create policy "Users update their own planner"
on public.meadow_planner for update
to authenticated
using ( (select auth.uid()) = user_id )
with check ( (select auth.uid()) = user_id );

drop policy if exists "Users delete their own planner" on public.meadow_planner;
create policy "Users delete their own planner"
on public.meadow_planner for delete
to authenticated
using ( (select auth.uid()) = user_id );
