-- Find people (Dec 2026). Safe to re-run.
--
-- Students choose whether verified employers can find them. Off by default: nobody appears
-- in Find people until they turn it on in Settings. Employers can save people and invite
-- them to apply to one of their jobs (one invite per person per job).

begin;

-- 1. The student's choice, plus a short line shown on their card ---------------------------
alter table public.student_profiles add column if not exists discoverable boolean not null default false;
alter table public.student_profiles add column if not exists discoverable_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'student_profiles_discoverable_note_len') then
    alter table public.student_profiles add constraint student_profiles_discoverable_note_len
      check (discoverable_note is null or char_length(discoverable_note) <= 120);
  end if;
end $$;

create index if not exists student_profiles_discoverable_idx
  on public.student_profiles (graduation_year)
  where discoverable;

-- 2. People an employer saved ---------------------------------------------------------------
create table if not exists public.recruiter_saved_people (
  recruiter_id uuid not null references public.profiles (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (recruiter_id, student_id)
);

alter table public.recruiter_saved_people enable row level security;

drop policy if exists "recruiter reads own saved people" on public.recruiter_saved_people;
create policy "recruiter reads own saved people" on public.recruiter_saved_people
  for select using (auth.uid() = recruiter_id);

drop policy if exists "recruiter deletes own saved people" on public.recruiter_saved_people;
create policy "recruiter deletes own saved people" on public.recruiter_saved_people
  for delete using (auth.uid() = recruiter_id);
-- Inserts go through /api/find-people, which checks the employer is verified and the
-- student chose to be found.

-- 3. Invites to apply -----------------------------------------------------------------------
create table if not exists public.talent_invites (
  id           uuid primary key default gen_random_uuid(),
  recruiter_id uuid not null references public.profiles (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  job_id       uuid not null references public.jobs (id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (recruiter_id, student_id, job_id)
);

create index if not exists talent_invites_student_idx on public.talent_invites (student_id, created_at desc);

alter table public.talent_invites enable row level security;

drop policy if exists "recruiter reads own invites" on public.talent_invites;
create policy "recruiter reads own invites" on public.talent_invites
  for select using (auth.uid() = recruiter_id);

drop policy if exists "student reads invites to them" on public.talent_invites;
create policy "student reads invites to them" on public.talent_invites
  for select using (auth.uid() = student_id);
-- Inserts go through /api/find-people (service role), same checks as saving.

commit;
