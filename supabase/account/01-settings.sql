-- CyberSid account: saved stories, preferences and profile picture follow the person (step 5)
-- Run once in the database SQL Editor. Safe to re-run: it only creates what is missing.
-- One row per signed-in person. Deleted automatically with the account (on delete cascade).
-- Nothing sensitive is kept: story ids, followed products and keywords, region, and an avatar name.

create table if not exists public.account_settings (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  saved      jsonb not null default '[]'::jsonb,      -- saved story ids, newest first
  prefs      jsonb not null default '{}'::jsonb,      -- {"products":[],"terms":[],"region":""}
  avatar     text check (avatar is null or avatar ~ '^[a-z]{2,16}$'),  -- e.g. "wolf"
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(saved) = 'array' and jsonb_array_length(saved) <= 1000),
  check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 20000)
);

alter table public.account_settings enable row level security;
drop policy if exists "own settings" on public.account_settings;
create policy "own settings" on public.account_settings
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- signed-out visitors can't see or touch anything here
revoke all on public.account_settings from anon;
grant select, insert, update, delete on public.account_settings to authenticated;
