-- DEV-72: "Anyone" profile visibility (Dec 2026). Safe to re-run.
--
-- The student chooses whether people outside SwypeJobs (anyone with the link, signed in or not)
-- can see their profile at /candidates/[id]. Off by default. Verified employers and the career
-- office can always see it, whatever the setting.
--
-- No new read policy: the share page checks this flag on the server and reads the public fields
-- with the service role, so signed-out visitors never get direct table access. Students already
-- update their own student_profiles row (as with `discoverable`).

begin;

alter table public.student_profiles add column if not exists public_profile boolean not null default false;

comment on column public.student_profiles.public_profile is
  'DEV-72: true = anyone with the link can see the public parts of this profile. Employers and the career office always can.';

commit;
