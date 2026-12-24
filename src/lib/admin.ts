import "server-only";
import { isUuid } from "./documents";
import { sql, sqlOne } from "./db";
import { getEngagement, listSessions, type SessionInput } from "./earnings";
import { activeOn, expand } from "./earnings-core";
import type { User } from "./auth";

/* ───────────────────────── Audit log ───────────────────────── */

export type AdminAction =
  | "view_dashboard" | "view_users" | "view_user" | "view_document" | "view_patient"
  | "view_record" | "view_earnings" | "open_file" | "open_record_file" | "open_prescription_pdf" | "view_audit"
  | "add_shift";

/** Records an admin view. Never blocks the page on failure. */
export async function logAdminView(admin: User, action: AdminAction, targetUserId?: string | null, targetId?: string | null) {
  try {
    await sql(
      "INSERT INTO admin_audit_log (admin_id, action, target_user_id, target_id) VALUES ($1, $2, $3, $4)",
      [admin.id, action, targetUserId ?? null, targetId ?? null],
    );
  } catch (e) {
    console.error("Audit log write failed", e);
  }
}

export type AuditEntry = {
  id: string; action: AdminAction; created_at: string; target_id: string | null;
  admin_name: string | null; target_user_id: string | null; target_user_name: string | null;
};

export async function listAudit(limit = 200) {
  return sql<AuditEntry>(
    `SELECT l.id::text, l.action, l.created_at, l.target_id, l.target_user_id,
            a.name AS admin_name, t.name AS target_user_name
       FROM admin_audit_log l
       LEFT JOIN users a ON a.id = l.admin_id
       LEFT JOIN users t ON t.id = l.target_user_id
      ORDER BY l.created_at DESC LIMIT $1`,
    [limit],
  );
}

/* ───────────────────────── Changes ───────────────────────── */

/**
 * Adds a planned one-off shift to a user's engagement: the only thing admins can change.
 * The shift and its audit entry are written together, so neither exists without the other.
 */
export async function addShiftAsAdmin(
  admin: User, userId: string, s: SessionInput,
): Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }> {
  const e = await getEngagement(userId, s.engagement_id);
  if (!e || e.archived) return { ok: false, error: "Engagement not found" };
  if (!activeOn(e, s.date)) return { ok: false, error: "That date is outside the engagement’s start and end dates" };
  const sameDay = expand([e], await listSessions(userId, s.date, s.date, [e.id]), s.date, s.date);
  if (sameDay.some((o) => o.status !== "cancelled" && o.start_time === s.start_time)) {
    return { ok: false, error: `${e.name} already has a shift starting at ${s.start_time} that day` };
  }
  const row = await sqlOne<{ id: string }>(
    `WITH shift AS (
       INSERT INTO engagement_sessions (engagement_id, date, start_time, end_time, hours)
       VALUES ($1, $2, $3, $4, $5) RETURNING id
     ), log AS (
       INSERT INTO admin_audit_log (admin_id, action, target_user_id, target_id)
       SELECT $6, 'add_shift', $7, id FROM shift
     )
     SELECT id FROM shift`,
    [e.id, s.date, s.start_time, s.end_time, s.hours, admin.id, userId],
  );
  return { ok: true, data: row! };
}

/* ───────────────────────── Dashboard ───────────────────────── */

export type Totals = {
  users: number; users_7d: number; users_30d: number; google_users: number; admins: number;
  active_30d: number; documents: number; document_files: number; document_bytes: number;
  patients: number; records: number; written_records: number; record_bytes: number;
  engagements: number; sessions_done: number;
};

export async function dashboardTotals() {
  return (await sqlOne<Totals>(
    `SELECT
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS users_7d,
       (SELECT count(*)::int FROM users WHERE created_at > now() - interval '30 days') AS users_30d,
       (SELECT count(*)::int FROM users WHERE google_sub IS NOT NULL) AS google_users,
       (SELECT count(*)::int FROM users WHERE is_admin) AS admins,
       (SELECT count(DISTINCT user_id)::int FROM sessions WHERE created_at > now() - interval '30 days') AS active_30d,
       (SELECT count(*)::int FROM documents) AS documents,
       (SELECT count(*)::int FROM document_files) AS document_files,
       (SELECT COALESCE(sum(size_bytes), 0)::float8 FROM document_files) AS document_bytes,
       (SELECT count(*)::int FROM patients) AS patients,
       (SELECT count(*)::int FROM patient_records) AS records,
       (SELECT count(*)::int FROM patient_records WHERE kind = 'prescription') AS written_records,
       (SELECT COALESCE(sum(size_bytes), 0)::float8 FROM patient_record_files) AS record_bytes,
       (SELECT count(*)::int FROM engagements) AS engagements,
       (SELECT count(*)::int FROM engagement_sessions WHERE status = 'done') AS sessions_done`,
  ))!;
}

export type WeekPoint = { week: string; signups: number; items: number };

/** New users and new items (documents + patient records) per ISO week, oldest first. */
export async function weeklyActivity(weeks = 12) {
  return sql<WeekPoint>(
    `WITH w AS (
       SELECT generate_series(date_trunc('week', now()) - ($1::int - 1) * interval '1 week',
                              date_trunc('week', now()), interval '1 week') AS week
     )
     SELECT to_char(w.week, 'YYYY-MM-DD') AS week,
            (SELECT count(*)::int FROM users u WHERE date_trunc('week', u.created_at) = w.week) AS signups,
            (SELECT count(*)::int FROM documents d WHERE date_trunc('week', d.created_at) = w.week)
          + (SELECT count(*)::int FROM patient_records r WHERE date_trunc('week', r.created_at) = w.week) AS items
       FROM w ORDER BY w.week`,
    [weeks],
  );
}

/* ───────────────────────── Users ───────────────────────── */

export type AdminUserRow = {
  id: string; name: string; email: string; created_at: string; is_admin: boolean;
  has_google: boolean; has_password: boolean; last_sign_in: string | null;
  documents: number; patients: number; records: number; engagements: number;
};

const USER_COLUMNS = `
  u.id, u.name, u.email, u.created_at, u.is_admin,
  (u.google_sub IS NOT NULL) AS has_google, (u.password_hash IS NOT NULL) AS has_password,
  (SELECT max(s.created_at) FROM sessions s WHERE s.user_id = u.id) AS last_sign_in,
  (SELECT count(*)::int FROM documents d WHERE d.user_id = u.id) AS documents,
  (SELECT count(*)::int FROM patients p WHERE p.user_id = u.id) AS patients,
  (SELECT count(*)::int FROM patient_records r WHERE r.user_id = u.id) AS records,
  (SELECT count(*)::int FROM engagements e WHERE e.user_id = u.id) AS engagements`;

export async function listUsers(q = "", limit = 100) {
  const term = q.trim().toLowerCase();
  return sql<AdminUserRow>(
    `SELECT ${USER_COLUMNS} FROM users u
      WHERE $1 = '' OR lower(u.name) LIKE '%' || $1 || '%' OR lower(u.email) LIKE '%' || $1 || '%'
      ORDER BY u.created_at DESC LIMIT $2`,
    [term.replace(/[\\%_]/g, (m) => "\\" + m), limit],
  );
}

export async function getAdminUser(id: string) {
  if (!isUuid(id)) return null;
  return sqlOne<AdminUserRow>(`SELECT ${USER_COLUMNS} FROM users u WHERE u.id = $1`, [id]);
}
