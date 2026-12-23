-- Company plans and their limits (DEV-68, Dec 24 2026). Safe to re-run.
--
-- Every company is on a plan: 'free' (default) or 'pro'. The numbers match lib/plans.ts:
--   Free: 3 open jobs, 1 seat (the owner alone).
--   Pro:  3 open jobs, up to 5 seats (owner included; a pending invite holds a seat).
-- Open jobs are jobs with is_active = true that aren't deleted, counted across everyone in the
-- company. Paused, closed, deleted and unverified-draft jobs don't count.
--
-- The app checks these limits in its API routes and shows the reason. The triggers below are
-- the backstop for writes that come straight from the browser (RLS / RPC). Staff writes with
-- the service role (admin console, SQL editor) can still set a plan or approve a job.
--
-- Section 5 adds checkout_sessions (upgrade requests / provider checkouts) for /checkout.
--
-- To move a company to Pro by hand (or POST the manual webhook, see lib/payments/manual.ts):
--   update public.companies set plan = 'pro' where id = '<company id>';

-- 1. The plan column ---------------------------------------------------------------------------
alter table public.companies add column if not exists plan text not null default 'free';

alter table public.companies drop constraint if exists companies_plan_check;
alter table public.companies add constraint companies_plan_check check (plan in ('free', 'pro'));

create or replace function public.company_seat_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case when p_plan = 'pro' then 5 else 1 end
$$;

create or replace function public.company_job_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select 3
$$;

-- 2. Signed-in users can't pick their own plan --------------------------------------------------
create or replace function public.companies_guard_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.plan := 'free';
  else
    new.plan := old.plan;
  end if;
  return new;
end $$;

drop trigger if exists companies_guard_plan on public.companies;
create trigger companies_guard_plan
  before insert or update on public.companies
  for each row execute function public.companies_guard_plan();

-- 3. Seats: members + pending invites can't go past the plan --------------------------------------
create or replace function public.enforce_company_seat_limit_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit integer;
  v_used integer;
begin
  select coalesce(plan, 'free') into v_plan from public.companies where id = new.company_id;
  v_limit := public.company_seat_limit(coalesce(v_plan, 'free'));
  select
    (select count(*) from public.company_members m where m.company_id = new.company_id)
    + (select count(*) from public.company_invites i
         where i.company_id = new.company_id and lower(i.email) is distinct from lower(new.email))
  into v_used;
  if v_used + 1 > v_limit then
    raise exception using
      errcode = 'P0001',
      message = case when coalesce(v_plan, 'free') = 'pro'
        then 'Pro plan allows up to 5 seats. Remove a teammate or withdraw an invite to add someone new.'
        else 'Free plan allows 1 seat — upgrade to Pro for up to 5.' end;
  end if;
  return new;
end $$;

drop trigger if exists company_invites_seat_limit on public.company_invites;
create trigger company_invites_seat_limit
  before insert on public.company_invites
  for each row execute function public.enforce_company_seat_limit_invite();

-- Joining (accepting an invite, or being added directly) counts members only: the invite
-- being accepted already held this person's seat.
create or replace function public.enforce_company_seat_limit_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit integer;
  v_used integer;
begin
  select coalesce(plan, 'free') into v_plan from public.companies where id = new.company_id;
  v_limit := public.company_seat_limit(coalesce(v_plan, 'free'));
  select count(*) into v_used
  from public.company_members m
  where m.company_id = new.company_id and m.user_id is distinct from new.user_id;
  if v_used + 1 > v_limit then
    raise exception using
      errcode = 'P0001',
      message = case when coalesce(v_plan, 'free') = 'pro'
        then 'Pro plan allows up to 5 seats. Remove a teammate or withdraw an invite to add someone new.'
        else 'Free plan allows 1 seat — upgrade to Pro for up to 5.' end;
  end if;
  return new;
end $$;

drop trigger if exists company_members_seat_limit on public.company_members;
create trigger company_members_seat_limit
  before insert on public.company_members
  for each row execute function public.enforce_company_seat_limit_member();

-- 4. Jobs: at most 3 open at once per company (browser writes) ---------------------------------
create or replace function public.enforce_company_job_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company public.company_members.company_id%type;
  v_plan text := 'free';
  v_active integer;
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.is_active is not true or new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_active is true then
    return new;
  end if;

  select company_id into v_company from public.company_members where user_id = new.recruiter_id limit 1;
  if v_company is not null then
    select coalesce(plan, 'free') into v_plan from public.companies where id = v_company;
  end if;

  select count(*) into v_active
  from public.jobs j
  where j.is_active is true
    and j.deleted_at is null
    and j.id is distinct from new.id
    and (
      j.recruiter_id = new.recruiter_id
      or (v_company is not null and j.recruiter_id in (select m.user_id from public.company_members m where m.company_id = v_company))
    );

  if v_active >= public.company_job_limit(coalesce(v_plan, 'free')) then
    raise exception using
      errcode = 'P0001',
      message = case when coalesce(v_plan, 'free') = 'pro'
        then 'Pro plan allows 3 open jobs at a time. Pause or close one to post another.'
        else 'Free plan allows 3 open jobs at a time. Pause or close one to post another.' end;
  end if;
  return new;
end $$;

drop trigger if exists jobs_company_job_limit on public.jobs;
create trigger jobs_company_job_limit
  before insert or update of is_active on public.jobs
  for each row execute function public.enforce_company_job_limit();

-- 5. Checkout sessions / upgrade requests ------------------------------------------------------
-- One row per "Continue to payment". With the manual provider (no payment provider yet) the
-- row is an upgrade request (status 'requested') for the team to follow up. With a real
-- provider it tracks the hosted checkout until the webhook marks it completed / canceled.
-- Only the service role writes here (app API routes). Company owners can read their own.
create table if not exists public.checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  requested_by uuid references auth.users(id) on delete set null,
  plan text not null check (plan in ('free', 'pro')),
  provider text not null default 'manual',
  status text not null default 'pending'
    check (status in ('pending', 'requested', 'completed', 'canceled', 'failed')),
  provider_session_id text,
  checkout_url text,
  amount numeric,
  currency text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists checkout_sessions_company_idx on public.checkout_sessions (company_id, created_at desc);
create unique index if not exists checkout_sessions_provider_session_key
  on public.checkout_sessions (provider, provider_session_id) where provider_session_id is not null;

alter table public.checkout_sessions enable row level security;

drop policy if exists checkout_sessions_owner_read on public.checkout_sessions;
create policy checkout_sessions_owner_read on public.checkout_sessions
  for select to authenticated
  using (
    exists (
      select 1 from public.company_members m
      where m.company_id = checkout_sessions.company_id
        and m.user_id = auth.uid()
        and m.role = 'owner'
    )
  );

notify pgrst, 'reload schema';
