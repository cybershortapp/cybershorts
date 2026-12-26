-- CyberSid Academy: certificates and saved progress (step 2)
-- Run once in the database SQL Editor. Safe to re-run: it only creates what is missing.
-- Nothing here holds personal data beyond what the certificate shows, and every table
-- is deleted automatically with the user's account (on delete cascade).

-- 1. Saved course progress, one row per person per course
create table if not exists public.academy_progress (
  user_id    uuid not null references auth.users(id) on delete cascade,
  course     text not null default 'PSF',
  done       jsonb not null default '{}'::jsonb,     -- finished lesson ids, e.g. {"1.1.1":1}
  updated_at timestamptz not null default now(),
  primary key (user_id, course)
);
alter table public.academy_progress enable row level security;
drop policy if exists "own progress" on public.academy_progress;
create policy "own progress" on public.academy_progress
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Certificates: created only by the server after a pass, never by the app directly
create table if not exists public.academy_certificates (
  id        text primary key
            check (id ~ '^[A-Z]{2,5}-[0-9]{2}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),   -- e.g. PSF-26-TPS9-Y66R
  user_id   uuid not null references auth.users(id) on delete cascade,
  course    text not null default 'PSF',
  name      text not null check (char_length(name) between 2 and 60),
  issued_on date not null default current_date,
  status    text not null default 'valid' check (status in ('valid', 'revoked')),
  hidden    boolean not null default false,          -- "Hide my certificate" switch
  unique (user_id, course)                           -- one certificate per person per course
);
alter table public.academy_certificates enable row level security;
drop policy if exists "read own certificates" on public.academy_certificates;
create policy "read own certificates" on public.academy_certificates
  for select to authenticated using (auth.uid() = user_id);
-- no insert/update/delete policies on purpose: only the server function can write here

-- 3. Final check attempts: answers are recorded and marked on the server
create table if not exists public.academy_attempts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  course     text not null default 'PSF',
  answers    jsonb not null default '{}'::jsonb,     -- question number -> chosen option
  started_at timestamptz not null default now()
);
alter table public.academy_attempts enable row level security;
-- no policies: the app can't read or change attempts, only the server function can

-- 4. The answer key: readable by the server only, so the correct answers never ship in the app
create table if not exists public.academy_answer_keys (
  course  text not null,
  q       int  not null,
  correct int  not null,
  primary key (course, q)
);
alter table public.academy_answer_keys enable row level security;
-- no policies: invisible to the app and to the public

-- 5. Public certificate check (the QR code and the verify page use this)
--    Returns only name, course, date and status. Never the email or the account.
create or replace function public.academy_verify_certificate(cid text)
returns table (name text, course text, issued_on date, status text)
language sql stable security definer set search_path = public as $$
  select c.name, c.course, c.issued_on, c.status
  from public.academy_certificates c
  where c.id = upper(trim(cid)) and not c.hidden
$$;
revoke all on function public.academy_verify_certificate(text) from public;
grant execute on function public.academy_verify_certificate(text) to anon, authenticated;

-- 6. "Hide my certificate" switch: people can change only their own
create or replace function public.academy_set_certificate_hidden(cid text, hide boolean)
returns void
language sql security definer set search_path = public as $$
  update public.academy_certificates set hidden = hide
  where id = upper(trim(cid)) and user_id = auth.uid()
$$;
revoke all on function public.academy_set_certificate_hidden(text, boolean) from public;
grant execute on function public.academy_set_certificate_hidden(text, boolean) to authenticated;
