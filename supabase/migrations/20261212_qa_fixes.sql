-- QA report fixes (Dec 2026). Safe to re-run.
--
-- Why: production was behind the app. Queries that name a missing column fail as a whole,
-- which caused: 0 rows in the CDC student/alumni directory (is_alumni), the student profile
-- stuck at 22% and "Add your university" after onboarding (work_history, projects, cgpa…),
-- and job salaries silently dropped (the job insert failed on application_deadline and the
-- retry stripped every optional field, salary included).
--
-- READ BEFORE RUNNING, section 5: after this runs, students only see jobs their campus has
-- approved. Every active job lands in the CDC review queue as Pending, so Discover will be
-- nearly empty until the CDC approves the backlog in /campus/approvals. To keep today's jobs
-- visible while the CDC catches up, uncomment the "grandfather" update in section 5.

begin;

-- 1. Student profile columns the app reads and writes -------------------------------------
alter table public.student_profiles add column if not exists is_alumni boolean not null default false;
alter table public.student_profiles add column if not exists mentorship_opt_in boolean not null default false;
alter table public.student_profiles add column if not exists cgpa numeric(3,2) check (cgpa is null or (cgpa >= 0 and cgpa <= 4));
alter table public.student_profiles add column if not exists department text;
alter table public.student_profiles add column if not exists preferred_locations text[] not null default '{}';
alter table public.student_profiles add column if not exists academic_history jsonb;
alter table public.student_profiles add column if not exists work_history jsonb not null default '[]'::jsonb;
alter table public.student_profiles add column if not exists projects jsonb not null default '[]'::jsonb;
alter table public.student_profiles add column if not exists certifications jsonb not null default '[]'::jsonb;

-- Alumni who signed in through the alumni portal: the flag was dropped because the column was missing.
update public.student_profiles sp
set is_alumni = true
from auth.users u
where u.id = sp.id
  and coalesce((u.raw_user_meta_data ->> 'alumni')::boolean, false) = true
  and sp.is_alumni = false;

-- 2. Other profile columns the app expects --------------------------------------------------
alter table public.profiles add column if not exists email_notifications boolean not null default true;
alter table public.recruiter_profiles add column if not exists company_size text;
alter table public.recruiter_profiles add column if not exists linkedin_url text;

-- 3. Job columns: targeting, deadline, lifecycle, review ------------------------------------
alter table public.jobs add column if not exists application_deadline date;
alter table public.jobs add column if not exists is_international boolean not null default false;
alter table public.jobs add column if not exists degree_programs text[] not null default '{}';
alter table public.jobs add column if not exists graduation_years int[] not null default '{}';
alter table public.jobs add column if not exists min_cgpa numeric(3,2);
alter table public.jobs add column if not exists experience_level text not null default 'any';
alter table public.jobs add column if not exists alumni_only boolean not null default false;
alter table public.jobs add column if not exists target_genders text[] not null default '{}';
alter table public.jobs add column if not exists departments text[] not null default '{}';
alter table public.jobs add column if not exists location_preferences text[] not null default '{}';
alter table public.jobs add column if not exists moderation_status text not null default 'pending';
alter table public.jobs add column if not exists closed_at timestamptz;
alter table public.jobs add column if not exists deleted_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jobs_moderation_status_check') then
    alter table public.jobs add constraint jobs_moderation_status_check
      check (moderation_status in ('pending', 'approved', 'rejected'));
  end if;
  -- Salary sanity for every new or edited row (NOT VALID: old rows are checked when next edited).
  if not exists (select 1 from pg_constraint where conname = 'jobs_salary_range_check') then
    alter table public.jobs add constraint jobs_salary_range_check
      check (
        (salary_min is null or salary_min > 0)
        and (salary_max is null or salary_max > 0)
        and (salary_min is null or salary_max is null or salary_min <= salary_max)
      ) not valid;
  end if;
end $$;

create index if not exists jobs_live_idx on public.jobs (is_active, created_at desc) where deleted_at is null;

-- 3b. One review per job per campus. The app upserts on (job_id, university) and so do the
--     triggers below, which fails without a unique index (ERROR 42P10). Drop duplicates
--     first, keeping a decided row (approved/rejected) over a pending one.
--     Production had the primary key on job_id alone (one review per job, ERROR 23505 when a
--     second campus is queued). Drop that single-column key; the unique index below replaces it.
do $$
declare
  pk record;
begin
  select c.conname, array_length(c.conkey, 1) as cols into pk
  from pg_constraint c
  where c.conrelid = 'public.campus_job_reviews'::regclass and c.contype = 'p';
  if found and pk.cols = 1 then
    execute format('alter table public.campus_job_reviews drop constraint %I', pk.conname);
  end if;
end $$;
delete from public.campus_job_reviews
where ctid in (
  select ctid from (
    select ctid,
           row_number() over (
             partition by job_id, university
             order by (status is distinct from 'pending') desc, ctid desc
           ) as rn
    from public.campus_job_reviews
  ) ranked
  where ranked.rn > 1
);
create unique index if not exists campus_job_reviews_job_university_key
  on public.campus_job_reviews (job_id, university);

-- 4. Server-owned job fields: employers can't approve their own job from the browser ----------
create or replace function public.jobs_guard_review_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.moderation_status := 'pending';
    new.deleted_at := null;
  else
    new.moderation_status := old.moderation_status;
    if old.deleted_at is not null then
      raise exception 'This job was deleted.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists jobs_guard_review_fields on public.jobs;
create trigger jobs_guard_review_fields
  before insert or update on public.jobs
  for each row execute function public.jobs_guard_review_fields();

-- Every new job enters each campus review queue it can reach.
create or replace function public.jobs_queue_for_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.campus_job_reviews (job_id, university, status)
  select new.id, campuses.university, 'pending'
  from (
    select distinct university from public.campus_staff where university is not null
    union
    select unnest(coalesce(new.target_universities, '{}'))
  ) campuses
  where campuses.university is not null
    and (
      coalesce(new.distribution_scope, 'network') <> 'partner_universities'
      or campuses.university = any(coalesce(new.target_universities, '{}'))
    )
  on conflict (job_id, university) do nothing;
  return new;
end $$;

drop trigger if exists jobs_queue_for_review on public.jobs;
create trigger jobs_queue_for_review
  after insert on public.jobs
  for each row execute function public.jobs_queue_for_review();

-- 5. Backfill the review queue: every active job without a decision becomes Pending ----------
insert into public.campus_job_reviews (job_id, university, status)
select j.id, c.university, 'pending'
from public.jobs j
cross join (select distinct university from public.campus_staff where university is not null) c
where j.is_active = true
  and j.deleted_at is null
  and (coalesce(j.distribution_scope, 'network') <> 'partner_universities' or c.university = any(coalesce(j.target_universities, '{}')))
on conflict (job_id, university) do nothing;

-- Optional "grandfather" step: keep jobs that are live today visible while the CDC reviews.
-- update public.campus_job_reviews set status = 'approved', reviewed_at = now()
-- where status = 'pending' and created_at < now() - interval '1 minute';

-- 5b. Only students (and alumni) can apply, save or pass; never on a closed/deleted job --------
create or replace function public.job_swipes_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  viewer_role text;
  job_row record;
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  select role into viewer_role from public.profiles where id = auth.uid();
  if viewer_role is distinct from 'student' or new.student_id is distinct from auth.uid() then
    raise exception 'Only students can apply to or save jobs.' using errcode = '42501';
  end if;
  if new.direction = 'right' then
    select is_active, deleted_at, closed_at, application_deadline into job_row from public.jobs where id = new.job_id;
    if not found or job_row.is_active is not true or job_row.deleted_at is not null or job_row.closed_at is not null
       or (job_row.application_deadline is not null and job_row.application_deadline < (now() at time zone 'Asia/Karachi')::date) then
      raise exception 'This job is no longer taking applications.' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists job_swipes_guard on public.job_swipes;
create trigger job_swipes_guard
  before insert or update on public.job_swipes
  for each row execute function public.job_swipes_guard();

-- 6. Activity log lookups ----------------------------------------------------------------
create index if not exists campus_audit_log_actor_idx on public.campus_audit_log (actor_id, created_at desc);
create index if not exists campus_job_reviews_university_idx on public.campus_job_reviews (university, status);

-- 7. Announcements can end (QA FEAT-7). Students already hide rows past expires_at.
alter table public.campus_announcements add column if not exists expires_at timestamptz;
create index if not exists campus_announcements_university_idx on public.campus_announcements (university, created_at desc);

-- 8. Indexes for the hot paths behind CDC Home, Reports, Jobs and Communication (QA PERF-1).
--    "if not exists" makes this safe to re-run; if an equivalent index already exists under
--    another name, drop the duplicate afterwards.
create index if not exists job_swipes_job_direction_idx on public.job_swipes (job_id, direction);
create index if not exists job_swipes_student_created_idx on public.job_swipes (student_id, created_at desc);
create index if not exists matches_job_idx on public.matches (job_id);
create index if not exists matches_student_idx on public.matches (student_id);
create index if not exists matches_recruiter_created_idx on public.matches (recruiter_id, created_at desc);
create index if not exists conversations_match_idx on public.conversations (match_id);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications (user_id) where is_read = false;
create index if not exists candidate_swipes_recruiter_job_idx on public.candidate_swipes (recruiter_id, job_id);
create index if not exists channel_members_channel_idx on public.channel_members (channel_id);
create index if not exists announcement_acks_announcement_idx on public.announcement_acks (announcement_id);
create index if not exists campus_event_rsvps_event_idx on public.campus_event_rsvps (event_id);
create index if not exists student_profiles_university_idx on public.student_profiles (university);

-- 9. Publish-later announcements (QA FEAT-7). Readers hide rows until publish_at;
--    notified_at marks that the scheduled notifications went out (claimed once).
alter table public.campus_announcements add column if not exists publish_at timestamptz;
alter table public.campus_announcements add column if not exists notified_at timestamptz;
alter table public.campus_announcements add column if not exists scheduled_channels jsonb;
create index if not exists campus_announcements_due_idx
  on public.campus_announcements (publish_at) where notified_at is null and publish_at is not null;

-- 10. Alumni referral leads (QA FEAT-8). Written and read through the service role by
--     /api/referrals and the CDC Jobs page; alumni may read their own rows.
create table if not exists public.alumni_referrals (
  id uuid primary key default gen_random_uuid(),
  university text not null,
  alumni_id uuid not null references auth.users (id) on delete cascade,
  company text not null check (char_length(company) between 2 and 120),
  role_title text not null check (char_length(role_title) between 2 and 120),
  link text,
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'new' check (status in ('new', 'contacted', 'posted', 'closed')),
  created_at timestamptz not null default now()
);
alter table public.alumni_referrals enable row level security;
drop policy if exists alumni_referrals_own_select on public.alumni_referrals;
create policy alumni_referrals_own_select on public.alumni_referrals
  for select using (auth.uid() = alumni_id);
create index if not exists alumni_referrals_university_idx on public.alumni_referrals (university, created_at desc);
create index if not exists alumni_referrals_alumni_idx on public.alumni_referrals (alumni_id, created_at desc);

commit;

-- Reload PostgREST's schema cache so the new columns are usable immediately.
notify pgrst, 'reload schema';
