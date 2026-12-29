-- CyberSid account: delete my account, and in-app feedback (step 6)
-- Run once in the database SQL Editor. Safe to re-run.

-- 1. Certificates stay valid after someone deletes their account (so anyone they shared it with can still
--    check it). The link to the deleted account is cleared; the certificate itself is only removed on request.
alter table public.academy_certificates alter column user_id drop not null;
alter table public.academy_certificates drop constraint if exists academy_certificates_user_id_fkey;
alter table public.academy_certificates
  add constraint academy_certificates_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- 2. "Delete my account" in the app: a signed-in person can delete their own account, and only their own.
--    Everything else linked to it goes with it automatically (saved stories, preferences, picture,
--    course progress, final check attempts). Their Google account is never touched.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first';
  end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 3. Feedback from the menu. The app can only ADD feedback, never read it. The hourly health check
--    emails new feedback to the CyberSid Gmail so you can reply.
create table if not exists public.feedback (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  user_id      uuid references auth.users(id) on delete set null,
  email        text check (email is null or (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  topic        text not null check (topic in ('General feedback', 'Problem with the app', 'Remove my certificate', 'Delete my data', 'Something else')),
  message      text not null check (char_length(message) between 3 and 2000),
  app_version  text check (app_version is null or char_length(app_version) <= 20),
  forwarded_at timestamptz
);
alter table public.feedback enable row level security;
drop policy if exists "app can add feedback" on public.feedback;
create policy "app can add feedback" on public.feedback
  for insert to anon, authenticated
  with check (forwarded_at is null and (user_id is null or user_id = auth.uid()));
-- no select, update or delete policies: nobody can read feedback from the app
