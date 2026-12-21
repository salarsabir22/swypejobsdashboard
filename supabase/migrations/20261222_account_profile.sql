-- My account profile details (DEV-40, Dec 22 2026). Safe to re-run.
--
-- Career office staff and admins had only a name on My account. They can now add a photo
-- (profiles.avatar_url, already there), a short bio (profiles.bio, already there), and these:
-- job title, work phone and website. Until this runs, the photo, name and bio still save and
-- the form says the other three need this update.

alter table public.profiles add column if not exists job_title text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists website_url text;
