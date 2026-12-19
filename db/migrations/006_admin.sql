-- Admins can view every user's data (read-only). Granted only with scripts/admin.mjs.
ALTER TABLE users ADD COLUMN is_admin boolean NOT NULL DEFAULT false;

-- Every admin page view and file open, for accountability.
CREATE TABLE admin_audit_log (
  id             bigserial PRIMARY KEY,
  admin_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  action         text NOT NULL,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  target_id      uuid,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_log_created_idx ON admin_audit_log (created_at DESC);
