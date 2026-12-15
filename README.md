# 🌻 Sunflower Tools

A mobile-first collection of everyday tools. Black & white, with a touch of sunflower.

**Tools**
- **Documents**: photograph or upload papers (multi-page photos or PDFs), add tags, dates, expiry
  and validity, then find them again by name, tag, number or upload date.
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

- **Auth:** email + password. The session cookie holds a random token; only its SHA-256 hash
  is stored in `sessions`. Every page and API route re-checks the session server-side.
- **Uploads:** photos are resized in the browser, then each page is uploaded separately
  (`POST /api/documents/:id/files`), so on a weak connection only the failed page is retried.
  The server checks the real file type from its magic bytes (JPEG/PNG/WebP/PDF only).
- **Files are private:** they're streamed through `/api/files/:id` after an ownership check;
  the bucket is never public.
- **Search:** each word must match the title, document number, issuer, "belongs to", notes,
  storage location or a tag. Filters: tags (all must match), category, validity status,
  holder, upload-date range, starred; sort by upload date, name or expiry.

## Adding a tool

1. Add tables in a new `db/migrations/00N_<tool>.sql`.
2. Put its queries in `src/lib/<tool>.ts`.
3. Add pages under `src/app/(main)/<tool>/` and a card on the home hub (`src/app/(main)/page.tsx`).

## Production notes

- Point `DATABASE_URL` at your Postgres and `S3_*` at AWS S3, Cloudflare R2, etc.
  (`S3_FORCE_PATH_STYLE=false` for AWS).
- Serve over HTTPS: session cookies are `Secure` in production.
- Local storage uses SeaweedFS (the MinIO images are no longer published publicly).
