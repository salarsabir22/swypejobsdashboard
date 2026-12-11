-- CDC feedback round (Dec 2026): mandatory gender, campus attachments, student-ID groups.
-- Safe to re-run. The app works without this migration (gender falls back to
-- campus_demographics and the attachments bucket is created on first upload),
-- but running it makes gender available to job targeting and speeds up ID matching.

-- 1. Gender on the student profile (job targeting reads student_profiles.gender).
alter table public.student_profiles add column if not exists gender text;

-- Backfill from demographics rows written before this column existed.
update public.student_profiles sp
set gender = case d.gender when 'nonbinary' then 'non_binary' else d.gender end
from public.campus_demographics d
where d.student_id = sp.id
  and sp.gender is null
  and d.gender is not null;

-- 2. Student-ID matching for groups ("all students with 2024 in their ID").
create index if not exists student_profiles_campus_student_id_idx
  on public.student_profiles (campus_student_id);

-- 3. Public bucket for event / announcement attachments (uploads go through
--    /api/campus/attachments with the service role, so no insert policy is needed).
insert into storage.buckets (id, name, public, file_size_limit)
values ('campus-attachments', 'campus-attachments', true, 20971520)
on conflict (id) do nothing;
