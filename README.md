# 🌻 Sunflower Tools

A mobile-first collection of everyday tools. Black & white, with a touch of sunflower.

**Tools**
- **Documents**: photograph or upload papers (multi-page photos or PDFs), add tags, dates, expiry
  and validity, then find them again by name, tag, detail or upload date. Professional categories
  for doctors (registration, degrees, CME, indemnity…) plus your own; documents belong to you or a
  family member; "More details" are free name/value pairs with suggested names per category.
  Dates are shown and typed as dd/mm/yyyy.
- **Earnings** (for doctors): add engagements (chambers paid per patient minus commission,
  hourly duties, monthly salary, OT by the hour or a fixed fee), plan them weekly or on specific
  dates, see clashes, log patients/hours on the calendar, and track earned vs. planned per month. **Received payment**
  records what was actually paid, and for which month's work, to show what is still to come.
- **Patients** (for doctors): "Log patient record" → pick a patient (search by name or phone) or
  add one on the spot → snap the paper prescription, or write one in the app (medicines with
  one-tap dose timings, advice, follow-up; "Repeat last prescription"). Written prescriptions are
  printed on your prescription pad as a PDF and shared through the phone's share sheet
  (WhatsApp, email…). Each patient has a full visit history.
- *More coming soon.*

**Stack:** Next.js 16 (App Router, Cache Components) · PostgreSQL with raw SQL (`pg`) ·
S3-compatible object storage · Tailwind CSS 4.

## Getting started

Requirements: Node 20.9+ (22+ recommended), Docker.

```bash
npm install
cp .env.example .env.local   # defaults match docker-compose
npm run setup                # starts Postgres + storage, runs migrations, creates the bucket
npm run dev
```

Open http://localhost:3000 and create an account.

**Try it on your phone:** run `npm run dev -- -H 0.0.0.0` and open `http://<your-computer-ip>:3000`
on the same Wi-Fi. (The camera button opens the phone camera directly.)

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run setup` | `docker compose up -d` + `db:migrate` + `storage:init` |
| `npm run db:migrate` | Applies new `db/migrations/*.sql` files, in order, once each |
| `npm run storage:init` | Creates the S3 bucket if missing |
| `npm run build` / `start` | Production build / server |
| `npm run typecheck` / `lint` | Checks |

## Project layout

```
db/migrations/        Plain SQL migrations (001_init.sql = full schema)
scripts/              migrate.mjs, storage-init.mjs
src/proxy.ts          Optimistic auth redirect (cookie present?)
src/lib/
  db.ts               pg Pool + sql() / sqlOne() / transaction() helpers
  auth.ts             Password hashing (bcrypt), DB-backed sessions, requireUser()
  documents.ts        All document SQL: search, CRUD, tags, files
  earnings-core.ts    Earnings maths shared by server & client: calendar expansion, pay, overlaps
  earnings.ts         All earnings SQL: engagements, weekly slots, sessions, payments, conflict check
  patients.ts         All patients SQL: patients, records, record files, prescription pad
  patients-core.ts    Patients helpers shared by server & client (age, medicine presets)
  prescription-pdf.ts Builds the prescription PDF (pdf-lib)
  uploads.ts          Checked file upload shared by Documents and Patients
  storage.ts          S3 put/get/delete
  image.ts            In-browser photo resize (≤2400px JPEG + 480px thumbnail)
src/app/
  (auth)/             /login, /register + server actions
  (main)/             Pages with the bottom nav: home hub, documents list/detail, account
  (form)/             Full-screen forms: /documents/new, /documents/[id]/edit
  api/                documents CRUD, page uploads + ordering, authenticated file streaming
src/components/       UI (BottomNav, DocumentCard, documents/* form, search, filters, gallery)
```

## How it works

- **Auth:** email + password, or Google sign-in. The session cookie holds a random token; only its
  SHA-256 hash is stored in `sessions`. Every page and API route re-checks the session server-side.
- **Google sign-in** (`src/lib/google.ts`, `/api/auth/google`): OpenID Connect code flow with PKCE,
  `state` and `nonce`. Users are matched by Google's `sub`; on first use a verified Google email
  links to an existing account with that email, otherwise a password-less account is created.
  Needs `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APP_URL`; redirect URI
  `<APP_URL>/api/auth/google/callback`.
- **Uploads:** photos are resized in the browser, then each page is uploaded separately
  (`POST /api/documents/:id/files`), so on a weak connection only the failed page is retried.
  The server checks the real file type from its magic bytes (JPEG/PNG/WebP/PDF only).
- **Files are private:** they're streamed through `/api/files/:id` after an ownership check;
  the bucket is never public.
- **Search:** each word must match the title, document number, issuer, "belongs to", notes,
  storage location or a tag. Filters: tags (all must match), category, validity status,
  holder, upload-date range, starred; sort by upload date, name or expiry.

## Admin

Admins see a dashboard at `/admin`: engagements running now, totals, weekly sign-ups and activity, every user
with their documents, patients (records, prescriptions, PDFs) and earnings. The only thing
admins can change is adding a planned shift to a user's engagement (**Add a shift** on the user's page).
Every admin page view, file open and added shift is written to `admin_audit_log` and shown under
**Audit log**. Non-admins get a 404 (checked in `src/proxy.ts` and again in each page and API route).

Admin is a flag on an existing account (`users.is_admin`), set only from the command line:

```bash
npm run admin -- grant you@example.com     # local
docker compose exec app node scripts/admin.mjs grant you@example.com   # on the server, in /opt/sunflower
# also: list, revoke <email>
```

## Adding a tool

1. Add tables in a new `db/migrations/00N_<tool>.sql`.
2. Put its queries in `src/lib/<tool>.ts`.
3. Add pages under `src/app/(main)/<tool>/` and a card on the home hub (`src/app/(main)/page.tsx`).

## Production

Live at **https://sunflower.tools**, on a Hostinger VPS (Ubuntu, Docker Compose):

| Service | Image | Notes |
| --- | --- | --- |
| `caddy` | `caddy:2-alpine` | Only public service (80/443). Automatic Let's Encrypt HTTPS; `www` → apex. |
| `app` | `sunflower-tools` (this repo's `Dockerfile`) | Next.js standalone server. Runs migrations + bucket init on start. |
| `postgres` | `postgres:17-alpine` | Data in the `pgdata` volume. |
| `storage` | `chrislusf/seaweedfs` | S3-compatible; files in the `storagedata` volume. |

Stack files: `deploy/docker-compose.yml`, `deploy/Caddyfile`. On the server they live in
`/opt/sunflower/` next to `.env` (generated DB and S3 secrets) and `s3.json`. Neither of those is in git.

**CI/CD** (`.github/workflows/ci-cd.yml`, GitHub Actions):
- Every PR and push: `lint`, `typecheck`, `build`.
- Push to `main`: builds the Docker image, streams it to the VPS over SSH (`docker load`, no registry),
  copies the stack files, runs `docker compose up -d`, then smoke-tests `https://sunflower.tools/login`.
- Repo secrets: `DEPLOY_SSH_KEY` (key for the `deploy` user), `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_USER`.

Handy commands on the server (`ssh deploy@<vps>`, then `cd /opt/sunflower`):
`docker compose ps`, `docker compose logs -f app`,
`docker compose exec postgres pg_dump -U sunflower sunflower > backup.sql`.

### Releasing

Every deploy bumps the version in `package.json` (shown on the sign-in and Account pages) in the
same PR as the change: `npm version patch|minor|major --no-git-tag-version` (patch for fixes,
minor for new features). Merging that PR to `main` deploys it.

Other hosts: point `DATABASE_URL` at your Postgres and `S3_*` at AWS S3, Cloudflare R2, etc.
(`S3_FORCE_PATH_STYLE=false` for AWS). Serve over HTTPS: session cookies are `Secure` in production.
