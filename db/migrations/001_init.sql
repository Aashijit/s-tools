-- Sunflower Tools: initial schema
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ───────────── Accounts ─────────────
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  name          text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

-- The cookie holds a random token; we only store its SHA-256 hash.
CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  user_agent  text
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- ───────────── Tool: Documents ─────────────
CREATE TABLE documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         text NOT NULL,
  category      text NOT NULL DEFAULT 'other',
  holder        text,          -- whose document it is (me, partner, child…)
  issuer        text,          -- who issued it (authority, company…)
  doc_number    text,          -- passport no., policy no., invoice no.…
  issue_date    date,
  valid_from    date,
  expiry_date   date,          -- optional
  remind_days   integer NOT NULL DEFAULT 30 CHECK (remind_days BETWEEN 0 AND 365),
  amount        numeric(14,2), -- receipts, bills, premiums
  currency      text,
  location      text,          -- where the physical original is kept
  notes         text,
  is_favorite   boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_from IS NULL OR expiry_date IS NULL OR valid_from <= expiry_date)
);
CREATE INDEX documents_user_created_idx ON documents (user_id, created_at DESC);
CREATE INDEX documents_user_expiry_idx  ON documents (user_id, expiry_date) WHERE expiry_date IS NOT NULL;
CREATE INDEX documents_title_trgm_idx   ON documents USING gin (title gin_trgm_ops);

-- One row per page / attachment (photo or PDF), ordered by position.
CREATE TABLE document_files (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id    uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  position       integer NOT NULL DEFAULT 0,
  storage_key    text NOT NULL,
  thumb_key      text,
  mime_type      text NOT NULL,
  original_name  text,
  size_bytes     bigint NOT NULL,
  width          integer,
  height         integer,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_files_doc_idx ON document_files (document_id, position);

CREATE TABLE tags (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name     text NOT NULL
);
CREATE UNIQUE INDEX tags_user_name_key ON tags (user_id, lower(name));

CREATE TABLE document_tags (
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  tag_id       uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (document_id, tag_id)
);
CREATE INDEX document_tags_tag_idx ON document_tags (tag_id);
