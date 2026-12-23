# SwypeJobs backend (Django)

A Django + Django REST Framework API that sits next to the Next.js app and reads the same
Supabase PostgreSQL database. Supabase still owns the schema, auth and RLS. Django adds a place
for server-side work (APIs, jobs, admin tooling) that doesn't fit in Next.js route handlers.

- Python 3.12+, Django 5.2 LTS, DRF, psycopg 3, gunicorn, whitenoise
- `GET /api/health/`: liveness plus a database round trip
- `GET /api/me/`: the signed-in Supabase user (JWT `sub`) and their `profiles` row
- `GET /api/jobs/`: paginated, read-only list of open jobs

## Layout

```
backend/
  manage.py
  config/
    settings/base.py   shared, env-driven settings
    settings/dev.py    local defaults (DEBUG, browsable API)
    settings/prod.py   requires DJANGO_SECRET_KEY + DATABASE_URL, HTTPS hardening
    settings/test.py   in-memory SQLite, fixed JWT secret
    urls.py  wsgi.py  asgi.py
  apps/core/
    models.py          unmanaged models for Supabase tables
    fields.py          TextArrayField (text[] on Postgres, JSON text on SQLite)
    authentication.py  Supabase JWT authentication for DRF
    views.py serializers.py urls.py
    migrations/        0001 creates the "django" schema, 0002 records the unmanaged models
    tests/             pytest-django suite
  conftest.py          creates the unmanaged tables in the test database
```

## Local setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # then fill in the values you need
python manage.py migrate      # creates Django's own tables (see "Database" below)
python manage.py runserver 8000
```

With no `DATABASE_URL`, the dev settings use a local `db.sqlite3`. That's enough for
`check` and to see the server start, but `/api/jobs/` and `/api/me/` need the Supabase tables,
so point `DATABASE_URL` at Supabase (a branch or a staging project is best) for real data.

Checks:

```bash
python manage.py check
ruff check .
ruff format --check .
pytest
```

The tests always use in-memory SQLite (`config.settings.test`), so they run offline and never
touch Supabase.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DJANGO_SETTINGS_MODULE` | yes | `config.settings.dev` locally, `config.settings.prod` when deployed (the Dockerfile sets prod) |
| `DJANGO_SECRET_KEY` | prod | `python -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DJANGO_DEBUG` | no | `true` only locally |
| `DJANGO_ALLOWED_HOSTS` | prod | Comma-separated hostnames, e.g. `api.swypejobs.com,swypejobs-api.onrender.com` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | for admin | e.g. `https://api.swypejobs.com` |
| `DATABASE_URL` | prod | Supabase Postgres, see below |
| `DB_CONN_MAX_AGE` | no | Seconds to keep connections open (default 60; `0` = close after each request) |
| `DB_CONNECT_TIMEOUT` | no | Seconds (default 10) |
| `DB_SSLMODE` | no | Overrides `sslmode` from the URL |
| `DJANGO_DB_SCHEMA` | no | Schema for Django's tables (default `django`) |
| `DB_SET_SEARCH_PATH` | no | `false` to stop sending `search_path` at connect time |
| `SUPABASE_URL` | for JWKS | `https://<project-ref>.supabase.co`; turns on RS256/ES256 verification via JWKS |
| `SUPABASE_JWT_SECRET` | for HS256 | Project Settings > JWT Keys > Legacy JWT secret |
| `SUPABASE_JWT_AUDIENCE` | no | Default `authenticated` |
| `SUPABASE_JWKS_ENABLED` | no | Defaults to on when `SUPABASE_URL` is set |
| `CORS_ALLOWED_ORIGINS` | prod | The Next.js origin(s), e.g. `https://app.swypejobs.com,http://localhost:3000` |
| `API_PAGE_SIZE` | no | Default 20 |
| `LOG_LEVEL` | no | Default `INFO` |
| `WEB_CONCURRENCY` / `PORT` | no | gunicorn workers / port in the container |

Set at least one of `SUPABASE_JWT_SECRET` or `SUPABASE_URL`, matching how your Supabase project
signs tokens. If neither is set, every token is rejected.

## Database (Supabase PostgreSQL)

### Connection string

Use the **Session pooler** string from Supabase > Connect, with `sslmode=require`:

```
postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
```

- Session mode (port 5432) suits Django: persistent connections (`CONN_MAX_AGE`) and a
  per-connection `search_path` both work, and it is IPv4-reachable (the direct
  `db.<ref>.supabase.co` host is IPv6-only unless you buy the IPv4 add-on).
- Avoid the transaction pooler (port 6543) for Django: it drops session settings such as
  `search_path` between transactions and doesn't support server-side cursors. If you have to use
  it, set `DB_CONN_MAX_AGE=0` and add `DISABLE_SERVER_SIDE_CURSORS` to the DB settings.
- Each gunicorn worker holds up to one connection. Keep workers × instances under the pooler's
  limit for your Supabase plan.

### Two schemas: Supabase's `public`, Django's `django`

Supabase owns `public` (profiles, jobs, ...), and its migrations live in `supabase/migrations`.
Django must never create or alter those tables, and its own tables (`auth_user`,
`django_session`, `django_admin_log`, `django_content_type`, `django_migrations`, ...) shouldn't
clutter `public` or show up in the Supabase Data API. So:

1. Every connection sets `search_path=django,public` (the `options` connect parameter in
   `config/settings/base.py`). New tables Django creates go into the first schema, `django`.
   Unqualified names such as `jobs` still resolve to `public.jobs`.
2. Migration `core.0001_django_schema` runs before every contrib migration and executes
   `CREATE SCHEMA IF NOT EXISTS django`.
3. Supabase tables are mapped with `managed = False` (`apps/core/models.py`), so `migrate` only
   records them in its migration state and never runs DDL on them.

The `django` schema isn't in Supabase's exposed schemas, so PostgREST and the anon/authenticated
roles can't reach it.

If your pooler ignores the `options` startup parameter, set `DB_SET_SEARCH_PATH=false` and put
the search path on the database role instead (best done with a dedicated role, below):

```sql
alter role django_api set search_path = django, public;
```

### Recommended: a dedicated database role

The `postgres` user bypasses RLS. Django queries run as whatever role is in `DATABASE_URL`, so
**RLS doesn't protect Django endpoints**. Every view has to apply its own filters (the jobs
endpoint does, see `JobQuerySet.open`). For production, create a least-privilege role:

```sql
create role django_api login password '<strong-password>';
create schema if not exists django authorization django_api;
grant usage on schema public to django_api;
grant select on public.profiles, public.recruiter_profiles, public.jobs, public.job_swipes to django_api;
alter role django_api set search_path = django, public;
```

Then use `postgres.<project-ref>` → `django_api.<project-ref>` in the pooler URL. Grant more
only as endpoints need it.

### Mapped Supabase tables (read-only, `managed = False`)

| Model | Table | Notes |
| --- | --- | --- |
| `Profile` | `public.profiles` | `id` = `auth.users.id` = JWT `sub` |
| `RecruiterProfile` | `public.recruiter_profiles` | Employer/company record; PK is also `profiles.id` |
| `Job` | `public.jobs` | FK `recruiter_id` → `recruiter_profiles.id` |
| `JobSwipe` | `public.job_swipes` | Student swipe (`right`/`left`/`saved`) on a job |

Only the columns the API uses are mapped; add more as needed (names match `types/index.ts`).
After you edit an unmanaged model, run `python manage.py makemigrations core`. It only changes
Django's migration state and never runs SQL against Supabase tables.

"Open" jobs for `/api/jobs/` means: `is_active`, not `closed_at`, not `deleted_at`,
`moderation_status = 'approved'` (network-wide approval) and `application_deadline` empty or not
yet passed. Campus-level approvals (`job_reviews`) aren't considered. That stays in the Next.js
feed logic (`lib/jobs/moderation.ts`).

## Auth

`apps.core.authentication.SupabaseJWTAuthentication` reads `Authorization: Bearer <access_token>`
(the Supabase session's `access_token`) and verifies it locally:

- **HS256** with `SUPABASE_JWT_SECRET` (the legacy JWT secret).
- **RS256 / ES256** from `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` (Supabase asymmetric
  signing keys), with issuer `{SUPABASE_URL}/auth/v1`. Keys are cached for 10 minutes.

`exp` and `sub` are required and `aud` must equal `SUPABASE_JWT_AUDIENCE`. `alg: none` and
unknown algorithms are rejected. On success, `request.user` is a lightweight `SupabaseUser`
(`id` = `sub`, `email`, `role`) and `request.auth` holds the claims. Django's own `auth_user`
table is used only for the Django admin.

## API

```
GET /api/health/   200 {"status": "ok", "database": "postgresql"}
                   503 {"status": "error", "database": "unavailable"}
GET /api/me/       401 without a valid token
                   200 {"id": "<uuid>", "email": "...", "role": "authenticated", "profile": {...} | null}
GET /api/jobs/?page=2
                   200 {"count": 42, "next": "...", "previous": "...", "results": [{"id", "title", "company_name", ...}]}
```

## Calling it from the Next.js app

Add `NEXT_PUBLIC_API_URL=https://api.swypejobs.com` to the Next.js env, set
`CORS_ALLOWED_ORIGINS` here to the site origin, and forward the Supabase access token:

```ts
// Client component
import { createClient } from "@/lib/supabase/client"

export async function fetchMe() {
  const supabase = createClient()
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/me/`, {
    headers: session ? { Authorization: `Bearer ${session.access_token}` } : {},
  })
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json()
}
```

Server components and route handlers can do the same with the server Supabase client. CORS only
matters for browser calls.

## Deploying

The image (`backend/Dockerfile`) runs gunicorn on `$PORT` with `config.settings.prod`, serves
static files (Django admin) through whitenoise, and doesn't run migrations at boot. Run
`python manage.py migrate` as a release or pre-deploy step. It only touches the `django` schema.

**Render**: New > Web Service > this repo, root directory `backend`, runtime Docker. Set the env
vars above. Pre-deploy command: `python manage.py migrate --noinput`. Health check path:
`/api/health/`.

**Railway**: New service from the repo, root directory `/backend` (picks up the Dockerfile), set
the env vars, and set the pre-deploy command to `python manage.py migrate --noinput`.

**Fly.io**: run `fly launch` inside `backend/` (it detects the Dockerfile). Set secrets with
`fly secrets set DJANGO_SECRET_KEY=... DATABASE_URL=...`, add
`[deploy] release_command = "python manage.py migrate --noinput"` and an HTTP check on
`/api/health/` to `fly.toml`.

After the first deploy, create an admin user once with `python manage.py createsuperuser`.

### Before going live

- Use a dedicated least-privilege DB role (above), not `postgres`.
- Set `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS` and `CORS_ALLOWED_ORIGINS` to the
  real domains.
- Size gunicorn workers against the Supabase pooler connection limit.
- Add error reporting (e.g. Sentry) and rate limiting (DRF throttling) as needed.
