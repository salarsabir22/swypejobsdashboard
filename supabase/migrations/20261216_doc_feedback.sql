-- Tester feedback round (Dec 16 2026). Safe to re-run.
--
-- Jobs can be marked Hybrid (on-site some days, remote others). The app works before this
-- runs: job saves drop the column and retry, and Hybrid just doesn't show yet.

begin;

alter table public.jobs add column if not exists is_hybrid boolean not null default false;

commit;
