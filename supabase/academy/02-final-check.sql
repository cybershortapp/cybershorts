-- CyberSid Academy: final check marking and certificate issuing (step 3)
-- Run once in the SQL Editor, after step 2 and 2b. Safe to re-run.
-- Everything here runs inside the database, so the correct answers and the pass mark
-- never reach the app, and a certificate can only be created by passing the check.
-- People must be signed in to take the final check.

-- One attempt = one go at the final check. Start a new one for each try.
create or replace function public.academy_start_attempt(p_course text default 'PSF')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  -- simple brake against scripted guessing: at most 20 attempts per person per day
  if (select count(*) from academy_attempts
      where user_id = uid and course = p_course and started_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many attempts today. Please try again tomorrow.' using errcode = 'P0001';
  end if;
  insert into academy_attempts (user_id, course) values (uid, p_course) returning id into new_id;
  return new_id;
end $$;

-- Record one answer (one go per question) and return the correct option, so the app can show it.
create or replace function public.academy_answer(p_attempt uuid, p_q int, p_choice int)
returns int
language plpgsql security definer set search_path = public as $$
declare
  a academy_attempts%rowtype;
  right_option int;
begin
  select * into a from academy_attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'Attempt not found' using errcode = 'P0002'; end if;
  if a.started_at < now() - interval '1 day' then raise exception 'This attempt has expired. Please start again.' using errcode = 'P0001'; end if;
  select correct into right_option from academy_answer_keys where course = a.course and q = p_q;
  if right_option is null then raise exception 'Unknown question' using errcode = 'P0002'; end if;
  if a.answers ? p_q::text then
    raise exception 'Already answered' using errcode = 'P0001';   -- one go per question
  end if;
  update academy_attempts set answers = answers || jsonb_build_object(p_q::text, p_choice) where id = p_attempt;
  return right_option;
end $$;

-- After the last question: mark the attempt and, on a pass, create (or return) the certificate.
-- Calling it again with a corrected name fixes the spelling; the credential ID and date stay the same.
create or replace function public.academy_issue_certificate(p_attempt uuid, p_name text)
returns table (id text, name text, issued_on date)
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  a academy_attempts%rowtype;
  total int;
  score int;
  clean text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  pass_mark constant int := 12;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  cid text;
  b bytea;
  i int;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if char_length(clean) < 2 or char_length(clean) > 60 then
    raise exception 'Please enter your name (2 to 60 characters)' using errcode = 'P0001';
  end if;
  select * into a from academy_attempts where academy_attempts.id = p_attempt and user_id = uid;
  if not found then raise exception 'Attempt not found' using errcode = 'P0002'; end if;

  select count(*), count(*) filter (where (a.answers ->> k.q::text)::int = k.correct)
    into total, score
    from academy_answer_keys k where k.course = a.course;
  if (select count(*) from jsonb_object_keys(a.answers)) < total then
    raise exception 'Answer every question first' using errcode = 'P0001';
  end if;
  if score < pass_mark then
    raise exception 'Not a pass yet' using errcode = 'P0001';
  end if;

  -- already certified for this course: keep the same ID and date, just update the name
  update academy_certificates c set name = clean
   where c.user_id = uid and c.course = a.course
   returning c.id, c.name, c.issued_on into id, name, issued_on;
  if found then return next; return; end if;

  -- new credential ID like PSF-26-TPS9-Y66R, from a secure random source
  loop
    b := gen_random_bytes(8);
    cid := upper(a.course) || '-' || to_char(now(), 'YY') || '-';
    for i in 0..7 loop
      cid := cid || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
      if i = 3 then cid := cid || '-'; end if;
    end loop;
    exit when not exists (select 1 from academy_certificates c where c.id = cid);
  end loop;

  insert into academy_certificates (id, user_id, course, name)
  values (cid, uid, a.course, clean)
  returning academy_certificates.id, academy_certificates.name, academy_certificates.issued_on into id, name, issued_on;
  return next;
end $$;

-- only signed-in people can use these
revoke all on function public.academy_start_attempt(text) from public, anon;
revoke all on function public.academy_answer(uuid, int, int) from public, anon;
revoke all on function public.academy_issue_certificate(uuid, text) from public, anon;
grant execute on function public.academy_start_attempt(text) to authenticated;
grant execute on function public.academy_answer(uuid, int, int) to authenticated;
grant execute on function public.academy_issue_certificate(uuid, text) to authenticated;
