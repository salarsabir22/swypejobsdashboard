-- DEV-90: "Share my contact details with employers" (Dec 2026). Safe to re-run.
--
-- On by default, which is how it worked before: employers a student is connected with see the
-- phone number and personal email. When off, the candidate page hides them from employers.
-- The career office is not affected. Text inside an uploaded CV is never changed.

begin;

alter table public.student_profiles add column if not exists share_contact boolean not null default true;

comment on column public.student_profiles.share_contact is
  'DEV-90: false = employers never see this student''s phone or personal email, even after a match.';

commit;
