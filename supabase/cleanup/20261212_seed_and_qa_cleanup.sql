-- Seed / test data cleanup for production (QA report DATA-8 and "Test data created during QA").
-- Run section 1 first and read the results. Section 2 only runs if you uncomment it.
-- Nothing here deletes applications or chats outright; jobs are soft-deleted (needs the
-- 20261212_qa_fixes migration for jobs.deleted_at).

-- 1. REVIEW: what would be cleaned up --------------------------------------------------------
select 'job' as kind, j.id, j.title, rp.company_name, j.created_at
from public.jobs j
left join public.recruiter_profiles rp on rp.id = j.recruiter_id
where j.deleted_at is null
  and (
    j.title ilike any (array['%test%', '%blah%', '%ggdgdgd%', '%pilot seed%', '%(Batch A)%', '%(Batch B)%'])
    or j.description ilike any (array['%blah blaha%', '%pilot seed%', '%ggdgdgd%', '%lorem ipsum%'])
    or rp.company_name ilike any (array['Test Company%', 'TechCorp Inc%', 'Salar dzz%', 'My company'])
    or j.id = 'f2ca43e0-127c-4c26-b0ca-f04f456165b1' -- "QA TEST listing - do not apply"
    or (j.application_deadline is not null and j.application_deadline < current_date and j.is_active)
  )
union all
select 'company', rp.id, rp.company_name, null, rp.created_at
from public.recruiter_profiles rp
where rp.company_name ilike any (array['Test Company%', 'TechCorp Inc%', 'Salar dzz%', 'My company', ''])
union all
select 'event', e.id, e.title, e.university, e.created_at
from public.campus_events e
where e.title ilike any (array['%test%', '%ggdgdgd%', '%pilot seed%'])
union all
select 'cv_link', sp.id, sp.resume_url, null, sp.updated_at
from public.student_profiles sp
where sp.resume_url ilike '%iobm.edu.pk%' and sp.resume_url not ilike '%/storage/%'
union all
select 'qa_chat', m.id, m.content, null, m.created_at
from public.messages m
where m.content = 'QA test message, please ignore'
order by kind, created_at;

-- Waitlist row from the landing-page QA run lives in the marketing site's store:
--   qa.landing.test@swypejobs.dev  → delete it there.

-- 2. APPLY (uncomment after reviewing section 1) ---------------------------------------------
-- begin;
--
-- -- Soft-delete seed / junk / expired jobs, and the QA test listing.
-- update public.jobs j set is_active = false, deleted_at = now()
-- from public.recruiter_profiles rp
-- where rp.id = j.recruiter_id and j.deleted_at is null and (
--   j.title ilike any (array['%test%', '%blah%', '%ggdgdgd%', '%pilot seed%'])
--   or j.description ilike any (array['%blah blaha%', '%pilot seed%', '%ggdgdgd%'])
--   or rp.company_name ilike any (array['Test Company%', 'TechCorp Inc%', 'Salar dzz%', 'My company'])
--   or j.id = 'f2ca43e0-127c-4c26-b0ca-f04f456165b1'
-- );
--
-- -- Close expired listings (they stay in history but leave Discover).
-- update public.jobs set is_active = false, closed_at = coalesce(closed_at, now())
-- where application_deadline < current_date and is_active;
--
-- -- Duplicate "(Batch A)/(Batch B)" roles: keep the newest per recruiter+base title.
-- with ranked as (
--   select id, row_number() over (
--     partition by recruiter_id, regexp_replace(title, '\s*\(Batch [A-Z]\)\s*$', '')
--     order by created_at desc) as rn
--   from public.jobs where title ~ '\(Batch [A-Z]\)' and deleted_at is null
-- )
-- update public.jobs set is_active = false, deleted_at = now() where id in (select id from ranked where rn > 1);
--
-- -- Seed CV links that point at the IoBM homepage.
-- update public.student_profiles set resume_url = null
-- where resume_url ilike '%iobm.edu.pk%' and resume_url not ilike '%/storage/%';
--
-- -- QA chat message.
-- delete from public.messages where content = 'QA test message, please ignore';
--
-- -- QA approval of "Finance Intern — Unilever Pakistan": back to Pending (only if wanted).
-- -- update public.campus_job_reviews r set status = 'pending', reviewed_at = null, reviewed_by = null
-- -- from public.jobs j where j.id = r.job_id and j.title = 'Finance Intern — Unilever Pakistan';
--
-- commit;
