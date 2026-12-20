-- QA launch blockers (Dec 18 2026). Safe to re-run.
--
-- Fixes from "SwypeJobs QA: live site and dashboard vs redesign" (16 Dec):
--   1. "Put on hold" failed with campus_job_reviews_status_check; Decline showed as On hold.
--   2. Pipeline "Shortlisted" failed with matches_pipeline_status_check.
--   3. The star and the Shortlisted status disagreed (5 starred, 0 shortlisted).
--   4. Shortlisting sent "calendly.com/your-company/30min" when no booking link was set.
--   5. A booking link like "https://not a link" could be saved.
--
-- The app already shows a plain message instead of the raw database error while this hasn't
-- run, but Hold and Shortlisted only work after it has.

begin;

-- 1. Review decisions: pending, approved, held, rejected (Decline) ---------------------------
alter table public.campus_job_reviews drop constraint if exists campus_job_reviews_status_check;
alter table public.campus_job_reviews add constraint campus_job_reviews_status_check
  check (status in ('pending', 'approved', 'held', 'rejected'));

-- 2. Pipeline stages the app offers ------------------------------------------------------------
alter table public.matches drop constraint if exists matches_pipeline_status_check;
alter table public.matches add constraint matches_pipeline_status_check
  check (pipeline_status is null or pipeline_status in ('chatting', 'shortlisted', 'interview', 'offer', 'hired', 'passed'));

-- 3. The star is the Shortlisted stage ---------------------------------------------------------
-- Starring someone still chatting moves them to Shortlisted; un-starring moves them back.
-- Setting the Shortlisted stage stars them. People further along keep their stage and star.
create or replace function public.matches_sync_shortlist()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.is_shortlisted is distinct from old.is_shortlisted
     and new.pipeline_status is not distinct from old.pipeline_status then
    if new.is_shortlisted and coalesce(new.pipeline_status, 'chatting') = 'chatting' then
      new.pipeline_status := 'shortlisted';
    elsif not new.is_shortlisted and new.pipeline_status = 'shortlisted' then
      new.pipeline_status := 'chatting';
    end if;
  elsif new.pipeline_status = 'shortlisted' then
    new.is_shortlisted := true;
  end if;
  return new;
end $$;

drop trigger if exists matches_sync_shortlist on public.matches;
create trigger matches_sync_shortlist
  before insert or update on public.matches
  for each row execute function public.matches_sync_shortlist();

update public.matches set pipeline_status = 'shortlisted'
where is_shortlisted and coalesce(pipeline_status, 'chatting') = 'chatting';
update public.matches set is_shortlisted = true
where pipeline_status = 'shortlisted' and not coalesce(is_shortlisted, false);

-- 4. No placeholder booking links in chat -------------------------------------------------------
-- Whatever sends the automatic shortlist message (an older trigger or client), a message that
-- still holds the sample link is rewritten to a plain opener before it is stored.
create or replace function public.messages_strip_placeholder_link()
returns trigger
language plpgsql
as $$
begin
  if new.content ilike '%calendly.com/your-company%' then
    new.content := regexp_replace(
      new.content,
      '\s*Here''s the Calendly link to book a 30 min session:\s*\S*calendly\.com/your-company\S*',
      ' Reply here to pick a time.',
      'i'
    );
    new.content := regexp_replace(new.content, '\S*calendly\.com/your-company\S*', '', 'gi');
  end if;
  return new;
end $$;

drop trigger if exists messages_strip_placeholder_link on public.messages;
create trigger messages_strip_placeholder_link
  before insert on public.messages
  for each row execute function public.messages_strip_placeholder_link();

-- Clean the six candidates who already got it.
-- messages_guard_update() only lets the sender edit a message, and the SQL editor has no signed-in
-- sender. Switch off that one trigger for this update, then switch it back on. It is all one
-- transaction: if anything fails, the guard stays on.
do $$
declare
  guards name[];
  guard name;
begin
  select coalesce(array_agg(t.tgname), '{}') into guards
  from pg_trigger t
  join pg_proc p on p.oid = t.tgfoid
  where t.tgrelid = 'public.messages'::regclass
    and p.proname = 'messages_guard_update'
    and not t.tgisinternal
    and t.tgenabled = 'O';

  foreach guard in array guards loop
    execute format('alter table public.messages disable trigger %I', guard);
  end loop;

  update public.messages
  set content = regexp_replace(
    content,
    '\s*Here''s the Calendly link to book a 30 min session:\s*\S*calendly\.com/your-company\S*',
    ' Reply here to pick a time.',
    'i'
  )
  where content ilike '%calendly.com/your-company%';

  foreach guard in array guards loop
    execute format('alter table public.messages enable trigger %I', guard);
  end loop;
end $$;

-- 5. Booking links must be real links -----------------------------------------------------------
update public.recruiter_profiles
set calendly_url = null
where calendly_url is not null
  and (calendly_url !~* '^https?://[^\s/]+\.[^\s]+$' or calendly_url ilike '%calendly.com/your-company%');

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'recruiter_profiles_calendly_url_check') then
    alter table public.recruiter_profiles add constraint recruiter_profiles_calendly_url_check
      check (calendly_url is null or calendly_url ~* '^https?://[^\s/]+\.[^\s]+$');
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
