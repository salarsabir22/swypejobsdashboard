-- Tester feedback round 2 (Dec 17 2026). Safe to re-run.
--
-- The app works before this runs: tools are dropped from saves and retried, and posting a
-- Fellowship / Freelance / Project job shows a clear "not available yet" message.

-- 1. Job types the job form already offers ---------------------------------------------------
-- "invalid input value for enum job_type: project" when posting a Project job (Kazim #24).
-- ADD VALUE can't run inside a transaction block on every setup, so these sit outside it.
alter type public.job_type add value if not exists 'fellowship';
alter type public.job_type add value if not exists 'freelance';
alter type public.job_type add value if not exists 'project';

begin;

-- 2. Tools (Shozab, Dec 16) --------------------------------------------------------------------
-- Students list the workplace tools they've used; employers list good-to-have tools on a job.
alter table public.student_profiles add column if not exists tools text[] not null default '{}';
alter table public.jobs add column if not exists tools text[] not null default '{}';

-- 3. Required application questions can't be skipped -------------------------------------------
-- The apply form already checks this; this makes it hold for every way of applying.
-- Only questions with a stored id are checked (a question without one can't be answered).
create or replace function public.enforce_required_screening_answers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  missing integer;
begin
  if new.direction::text <> 'right' then
    return new;
  end if;

  select count(*) into missing
  from public.jobs j
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(j.screening_questions) = 'array' then j.screening_questions else '[]'::jsonb end
  ) q
  where j.id = new.job_id
    and coalesce((q ->> 'required')::boolean, false)
    and coalesce(trim(q ->> 'prompt'), '') <> ''
    and coalesce(q ->> 'id', '') <> ''
    and not exists (
      select 1
      from public.job_application_answers a
      where a.job_id = new.job_id
        and a.student_id = new.student_id
        and a.question_id = q ->> 'id'
        and (coalesce(trim(a.answer_text), '') <> '' or a.media_url is not null)
    );

  if missing > 0 then
    raise exception 'Answer the required questions before applying.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists job_swipes_required_answers on public.job_swipes;
create trigger job_swipes_required_answers
  before insert on public.job_swipes
  for each row execute function public.enforce_required_screening_answers();

-- 4. Data cleanup -----------------------------------------------------------------------------
-- Clearbit's logo service shut down, so these URLs no longer load (Kazim #26). The app shows
-- the company's initials instead; employers can upload a logo from their profile.
update public.recruiter_profiles
set logo_url = null
where logo_url ilike '%logo.clearbit.com%';

-- Test accounts had the IoBM homepage as their "resume", so Resume opened iobm.edu.pk (Kazim #27).
update public.student_profiles
set resume_url = null
where resume_url ~* '^https?://(www\.)?iobm\.edu\.pk/?$';

commit;
