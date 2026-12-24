import "server-only";
import type { PoolClient } from "pg";
import { sql, sqlOne, transaction } from "./db";
import { isUuid } from "./documents";
import {
  COLORS, DEFAULT_CURRENCY, KINDS, activeOn, addDays, expand, formatDay, formatTimeRange, isISODate, isMonth, isTime,
  monthStart, overlappingPairs, sessionAmount, type Engagement, type Kind, type NextDates, type Occurrence, type Payment, type Session, type SessionStatus,
} from "./earnings-core";

/* ───────────────────────── Reads ───────────────────────── */

const ENGAGEMENT_COLUMNS = `
  e.id, e.kind, e.name, e.location, e.color, e.currency, e.start_date, e.end_date, e.is_recurring,
  e.fee_per_patient, e.commission_type, e.commission_value, e.expected_patients,
  e.hourly_rate, e.ot_pay_mode, e.fixed_fee, e.parent_id, e.monthly_salary, e.notes, e.archived,
  COALESCE((SELECT json_agg(json_build_object(
                    'id', s.id, 'weekday', s.weekday,
                    'start_time', to_char(s.start_time, 'HH24:MI'),
                    'end_time', to_char(s.end_time, 'HH24:MI'))
                  ORDER BY s.weekday, s.start_time)
              FROM engagement_slots s WHERE s.engagement_id = e.id), '[]') AS slots`;

const SESSION_COLUMNS = `
  x.id, x.engagement_id, x.slot_id, x.date,
  to_char(x.start_time, 'HH24:MI') AS start_time, to_char(x.end_time, 'HH24:MI') AS end_time,
  x.status, x.patient_count, x.hours, x.amount, x.notes`;

export async function listEngagements(userId: string, opts: { archived?: boolean } = {}) {
  return sql<Engagement>(
    `SELECT ${ENGAGEMENT_COLUMNS} FROM engagements e
      WHERE e.user_id = $1 ${opts.archived === undefined ? "" : "AND e.archived = $2"}
      ORDER BY e.archived, lower(e.name)`,
    opts.archived === undefined ? [userId] : [userId, opts.archived],
  );
}

/** Next planned date per engagement, for the lists. Engagements without any saved session are left out. */
export async function nextDates(userId: string, today: string): Promise<NextDates> {
  const rows = await sql<{ engagement_id: string; next: string | null }>(
    `SELECT x.engagement_id, min(x.date) FILTER (WHERE x.status = 'planned' AND x.date >= $2) AS next
       FROM engagement_sessions x JOIN engagements e ON e.id = x.engagement_id
      WHERE e.user_id = $1
      GROUP BY x.engagement_id`,
    [userId, today],
  );
  return new Map(rows.map((r) => [r.engagement_id, r.next]));
}

export async function getEngagement(userId: string, id: string) {
  if (!isUuid(id)) return null;
  return sqlOne<Engagement>(
    `SELECT ${ENGAGEMENT_COLUMNS} FROM engagements e WHERE e.id = $1 AND e.user_id = $2`,
    [id, userId],
  );
}

/** One-off shifts from today on that are still only planned (what the form edits). */
export async function upcomingShifts(userId: string, engagementId: string, today: string) {
  if (!isUuid(engagementId)) return [];
  return sql<Session>(
    `SELECT ${SESSION_COLUMNS} FROM engagement_sessions x JOIN engagements e ON e.id = x.engagement_id
      WHERE e.user_id = $1 AND x.engagement_id = $2 AND x.slot_id IS NULL
        AND x.status = 'planned' AND x.date >= $3
      ORDER BY x.date, x.start_time`,
    [userId, engagementId, today],
  );
}

export async function listSessions(userId: string, from: string, to: string, engagementIds?: string[]) {
  return sql<Session>(
    `SELECT ${SESSION_COLUMNS} FROM engagement_sessions x JOIN engagements e ON e.id = x.engagement_id
      WHERE e.user_id = $1 AND x.date BETWEEN $2 AND $3
        ${engagementIds ? "AND x.engagement_id = ANY($4::uuid[])" : ""}
      ORDER BY x.date, x.start_time`,
    engagementIds ? [userId, from, to, engagementIds] : [userId, from, to],
  );
}

/**
 * Everything the calendar and summaries need for a date range. Archived engagements
 * no longer plan anything, but their history counts: logged sessions, and salary up
 * to its end date.
 */
export async function loadCalendar(userId: string, from: string, to: string) {
  const [all, sessions] = await Promise.all([listEngagements(userId), listSessions(userId, from, to)]);
  const withSessions = new Set(sessions.map((s) => s.engagement_id));
  const engagements = all
    .filter((e) => !e.archived || withSessions.has(e.id) || (e.kind === "salary" && e.end_date))
    .map((e) => (e.archived ? { ...e, slots: [], is_recurring: false } : e));
  return { engagements, sessions, occurrences: expand(engagements, sessions, from, to) };
}

/** A planned block of work with whose it is, for the admin view. */
export type DutyBlock = Pick<Occurrence, "key" | "date" | "start_time" | "end_time" | "status"> &
  Pick<Engagement, "name" | "color" | "kind"> & { user_id: string; user_name: string };

/**
 * Planned work from two days ago to tomorrow, for everyone or one user: enough to tell what
 * is running now in any timezone, overnight shifts included. For admin pages only.
 */
export async function plannedAroundNow(today: string, userId?: string): Promise<DutyBlock[]> {
  const [from, to] = [addDays(today, -2), addDays(today, 1)];
  const engagements = await sql<Engagement & { user_id: string; user_name: string }>(
    `SELECT ${ENGAGEMENT_COLUMNS}, u.id AS user_id, u.name AS user_name
       FROM engagements e JOIN users u ON u.id = e.user_id
      WHERE NOT e.archived ${userId ? "AND e.user_id = $1" : ""}
      ORDER BY lower(u.name), lower(e.name)`,
    userId ? [userId] : [],
  );
  if (!engagements.length) return [];
  const sessions = await sql<Session>(
    `SELECT ${SESSION_COLUMNS} FROM engagement_sessions x
      WHERE x.engagement_id = ANY($1::uuid[]) AND x.date BETWEEN $2 AND $3`,
    [engagements.map((e) => e.id), from, to],
  );
  const byEngagement = Map.groupBy(sessions, (s) => s.engagement_id);
  // One engagement at a time: clashes between them don't matter here.
  return engagements.flatMap((e) =>
    expand([e], byEngagement.get(e.id) ?? [], from, to)
      .filter((o) => o.status === "planned")
      .map((o) => ({
        key: o.key, date: o.date, start_time: o.start_time, end_time: o.end_time, status: o.status,
        name: e.name, color: e.color, kind: e.kind, user_id: e.user_id, user_name: e.user_name,
      })),
  );
}

/* ───────────────────────── Engagement input ───────────────────────── */

export type SlotInput = { weekday: number; start_time: string; end_time: string };
export type ShiftInput = { date: string; start_time: string; end_time: string };

export type EngagementInput = {
  kind: Kind;
  name: string;
  location: string | null;
  color: string;
  currency: string;
  start_date: string;
  end_date: string | null;
  is_recurring: boolean;
  fee_per_patient: number | null;
  commission_type: "percent" | "fixed" | null;
  commission_value: number | null;
  expected_patients: number | null;
  hourly_rate: number | null;
  ot_pay_mode: "hourly" | "fixed" | null;
  fixed_fee: number | null;
  parent_id: string | null;
  monthly_salary: number | null;
  notes: string | null;
  slots: SlotInput[];
  shifts: ShiftInput[];
};

type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

const MAX_MONEY = 1e9;

/** Validates untrusted JSON. Fields that don't apply to the kind are cleared. */
export function parseEngagementInput(body: unknown, today: string): Parsed<EngagementInput> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const str = (k: string, max = 200) => {
    const v = typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "";
    return v || null;
  };
  const num = (k: string): number | null | undefined => {
    if (b[k] === "" || b[k] == null) return null;
    const n = Number(b[k]);
    return Number.isFinite(n) && n >= 0 && n < MAX_MONEY ? Math.round(n * 100) / 100 : undefined;
  };

  const kind = KINDS.find((k) => k.value === b.kind)?.value;
  if (!kind) return { ok: false, error: "Choose what kind of engagement this is" };
  const name = str("name", 120);
  if (!name) return { ok: false, error: kind === "chamber" ? "Please name the chamber" : "Please add the organisation’s name" };

  const start_date = isISODate(b.start_date) ? b.start_date : today;
  const end_date = isISODate(b.end_date) ? b.end_date : null;
  if (end_date && end_date < start_date) return { ok: false, error: "The end date must be after the start date" };

  const d: EngagementInput = {
    kind, name,
    location: str("location", 160),
    color: COLORS.includes(b.color as string) ? (b.color as string) : COLORS[0],
    currency: (str("currency", 3) ?? DEFAULT_CURRENCY).toUpperCase(),
    start_date, end_date,
    is_recurring: kind === "salary" ? true : b.is_recurring !== false,
    fee_per_patient: null, commission_type: null, commission_value: null, expected_patients: null,
    hourly_rate: null, ot_pay_mode: null, fixed_fee: null, parent_id: null, monthly_salary: null,
    notes: str("notes", 5000),
    slots: [], shifts: [],
  };
  if (!/^[A-Z]{3}$/.test(d.currency)) return { ok: false, error: "Currency must be a 3-letter code, like INR" };

  const money = (k: string, label: string, required = true): number | null | string => {
    const v = num(k);
    if (v === undefined) return `${label} must be a number`;
    if (v === null && required) return `Please enter the ${label.toLowerCase()}`;
    return v;
  };

  switch (kind) {
    case "chamber": {
      const fee = money("fee_per_patient", "Fee per patient");
      if (typeof fee === "string") return { ok: false, error: fee };
      d.fee_per_patient = fee;
      d.commission_type = b.commission_type === "fixed" ? "fixed" : "percent";
      const c = money("commission_value", "Commission", false);
      if (typeof c === "string") return { ok: false, error: c };
      d.commission_value = c ?? 0;
      if (d.commission_type === "percent" && d.commission_value > 100) return { ok: false, error: "Commission can’t be more than 100%" };
      if (d.commission_type === "fixed" && d.commission_value > (fee ?? 0)) return { ok: false, error: "Commission can’t be more than the fee" };
      const p = b.expected_patients === "" || b.expected_patients == null ? null : Number(b.expected_patients);
      if (p !== null && !(Number.isInteger(p) && p >= 0 && p <= 1000)) return { ok: false, error: "Expected patients must be a whole number" };
      d.expected_patients = p;
      break;
    }
    case "hourly": {
      const r = money("hourly_rate", "Hourly rate");
      if (typeof r === "string") return { ok: false, error: r };
      d.hourly_rate = r;
      break;
    }
    case "salary": {
      const s = money("monthly_salary", "Monthly salary");
      if (typeof s === "string") return { ok: false, error: s };
      d.monthly_salary = s;
      break;
    }
    case "ot": {
      d.ot_pay_mode = b.ot_pay_mode === "fixed" ? "fixed" : "hourly";
      const v = d.ot_pay_mode === "fixed" ? money("fixed_fee", "Fixed fee") : money("hourly_rate", "Hourly rate");
      if (typeof v === "string") return { ok: false, error: v };
      if (d.ot_pay_mode === "fixed") d.fixed_fee = v;
      else d.hourly_rate = v;
      d.parent_id = typeof b.parent_id === "string" && isUuid(b.parent_id) ? b.parent_id : null;
      break;
    }
  }

  // Weekly slots (recurring) or one-off shifts.
  const rawSlots = Array.isArray(b.slots) ? b.slots.slice(0, 50) : [];
  const rawShifts = Array.isArray(b.shifts) ? b.shifts.slice(0, 200) : [];
  if (d.is_recurring) {
    const seen = new Set<string>();
    for (const s of rawSlots as Record<string, unknown>[]) {
      const weekday = Number(s?.weekday);
      if (!(Number.isInteger(weekday) && weekday >= 1 && weekday <= 7)) return { ok: false, error: "Invalid weekday" };
      if (!isTime(s.start_time) || !isTime(s.end_time)) return { ok: false, error: "Please set a start and end time for every day" };
      if (s.start_time === s.end_time) return { ok: false, error: "Start and end time can’t be the same" };
      const key = `${weekday}|${s.start_time}|${s.end_time}`;
      if (seen.has(key)) continue;
      seen.add(key);
      d.slots.push({ weekday, start_time: s.start_time, end_time: s.end_time });
    }
    if (!d.slots.length && kind !== "salary") return { ok: false, error: "Pick at least one day and time" };
  } else {
    for (const s of rawShifts as Record<string, unknown>[]) {
      if (!isISODate(s?.date)) return { ok: false, error: "Every shift needs a date" };
      if (!isTime(s.start_time) || !isTime(s.end_time)) return { ok: false, error: "Every shift needs a start and end time" };
      if (s.start_time === s.end_time) return { ok: false, error: "Start and end time can’t be the same" };
      d.shifts.push({ date: s.date, start_time: s.start_time, end_time: s.end_time });
    }
  }
  return { ok: true, data: d };
}

/* ───────────────────────── Conflicts ───────────────────────── */

const CONFLICT_WINDOW_DAYS = 84; // look 12 weeks ahead for clashes with the weekly plan

/**
 * Times in the new plan that overlap another active engagement, from today on.
 * OT under a parent engagement may overlap its parent (surgery during hospital duty).
 */
export async function findConflicts(userId: string, input: EngagementInput, today: string, selfId?: string) {
  const from = input.start_date > today ? input.start_date : today;
  let to = addDays(from, CONFLICT_WINDOW_DAYS);
  if (input.end_date && input.end_date < to) to = input.end_date;
  for (const s of input.shifts) if (s.date > to) to = s.date;
  if (from > to) return [];

  const others = (await listEngagements(userId, { archived: false })).filter(
    (e) => e.id !== selfId && e.id !== input.parent_id && !(e.kind === "ot" && e.parent_id === selfId && selfId),
  );
  if (!others.length) return [];
  const sessions = await listSessions(userId, addDays(from, -1), to, others.map((e) => e.id));
  const theirs = expand(others, sessions, addDays(from, -1), to);

  const mine = expand(
    [{
      ...input, id: "self", archived: false,
      slots: input.slots.map((s, i) => ({ ...s, id: `slot-${i}` })),
    }],
    input.shifts.map((s, i) => ({
      ...s, id: `shift-${i}`, engagement_id: "self", slot_id: null, status: "planned" as SessionStatus,
      patient_count: null, hours: null, amount: null, notes: null,
    })),
    from, to,
  );

  const names = new Map(others.map((e) => [e.id, e.name]));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const [m, t] of overlappingPairs(mine, theirs)) {
    // Weekly clashes repeat every week: report each (weekday, time, engagement) once.
    const key = input.is_recurring
      ? `${formatDay(m.date, { weekday: "long" })}|${m.start_time}|${t.engagement_id}|${t.start_time}`
      : `${m.date}|${t.engagement_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const when = input.is_recurring
      ? `${formatDay(m.date, { weekday: "long" })}s from ${formatDay(m.date)}`
      : formatDay(m.date);
    out.push(`${when} ${formatTimeRange(m.start_time, m.end_time)} overlaps ${names.get(t.engagement_id)} (${formatTimeRange(t.start_time, t.end_time)})`);
    if (out.length >= 6) break;
  }
  return out;
}

/* ───────────────────────── Engagement writes ───────────────────────── */

const FIELDS = [
  "kind", "name", "location", "color", "currency", "start_date", "end_date", "is_recurring",
  "fee_per_patient", "commission_type", "commission_value", "expected_patients", "hourly_rate",
  "ot_pay_mode", "fixed_fee", "parent_id", "monthly_salary", "notes",
] as const;

async function checkParent(client: PoolClient, userId: string, parentId: string | null, selfId?: string) {
  if (!parentId) return null;
  if (parentId === selfId) return null;
  const row = await client.query("SELECT 1 FROM engagements WHERE id = $1 AND user_id = $2", [parentId, userId]);
  return row.rowCount ? parentId : null;
}

export async function createEngagement(userId: string, d: EngagementInput) {
  return transaction(async (client) => {
    const parent = await checkParent(client, userId, d.parent_id);
    const values = FIELDS.map((f) => (f === "parent_id" ? parent : d[f]));
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO engagements (user_id, ${FIELDS.join(", ")})
       VALUES ($1, ${FIELDS.map((_, i) => `$${i + 2}`).join(", ")}) RETURNING id`,
      [userId, ...values],
    );
    const id = rows[0].id;
    await syncSlots(client, id, d.slots);
    await syncShifts(client, id, d.shifts, d.start_date);
    return id;
  });
}

/** Returns false when the engagement doesn't exist or isn't the user's. */
export async function updateEngagement(userId: string, id: string, d: EngagementInput, today: string) {
  if (!isUuid(id)) return false;
  return transaction(async (client) => {
    const parent = await checkParent(client, userId, d.parent_id, id);
    const values = FIELDS.map((f) => (f === "parent_id" ? parent : d[f]));
    const res = await client.query(
      `UPDATE engagements SET ${FIELDS.map((f, i) => `${f} = $${i + 3}`).join(", ")}, updated_at = now()
        WHERE id = $1 AND user_id = $2`,
      [id, userId, ...values],
    );
    if (!res.rowCount) return false;
    await syncSlots(client, id, d.is_recurring ? d.slots : []);
    if (!d.is_recurring) await syncShifts(client, id, d.shifts, today);
    return true;
  });
}

/**
 * Replaces the weekly slots, keeping the ids of slots that survive (exact match first,
 * then same weekday with new times) so logged sessions stay attached to them.
 */
async function syncSlots(client: PoolClient, engagementId: string, slots: SlotInput[]) {
  const { rows: existing } = await client.query<{ id: string; weekday: number; start_time: string; end_time: string }>(
    `SELECT id, weekday, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time
       FROM engagement_slots WHERE engagement_id = $1`,
    [engagementId],
  );
  const unused = new Set(existing.map((s) => s.id));
  const pending: SlotInput[] = [];
  for (const s of slots) {
    const same = existing.find((x) => unused.has(x.id) && x.weekday === s.weekday && x.start_time === s.start_time && x.end_time === s.end_time);
    if (same) unused.delete(same.id);
    else pending.push(s);
  }
  for (const s of pending) {
    const reuse = existing.find((x) => unused.has(x.id) && x.weekday === s.weekday);
    if (reuse) {
      unused.delete(reuse.id);
      await client.query("UPDATE engagement_slots SET start_time = $2, end_time = $3 WHERE id = $1", [reuse.id, s.start_time, s.end_time]);
      // Planned-only overrides keep pointing at the slot but take its new times.
      await client.query(
        `UPDATE engagement_sessions SET start_time = $2, end_time = $3, updated_at = now()
          WHERE slot_id = $1 AND status = 'planned'`,
        [reuse.id, s.start_time, s.end_time],
      );
    } else {
      await client.query(
        "INSERT INTO engagement_slots (engagement_id, weekday, start_time, end_time) VALUES ($1, $2, $3, $4)",
        [engagementId, s.weekday, s.start_time, s.end_time],
      );
    }
  }
  if (unused.size) {
    const ids = [...unused];
    // Bare "planned" rows for a removed slot carry nothing worth keeping; logged ones stay as history.
    await client.query(
      `DELETE FROM engagement_sessions WHERE slot_id = ANY($1::uuid[]) AND status = 'planned'
          AND patient_count IS NULL AND hours IS NULL AND amount IS NULL AND notes IS NULL`,
      [ids],
    );
    await client.query("DELETE FROM engagement_slots WHERE id = ANY($1::uuid[])", [ids]);
  }
}

/** Replaces planned one-off shifts dated `from` or later with the given list. Logged shifts are kept. */
async function syncShifts(client: PoolClient, engagementId: string, shifts: ShiftInput[], from: string) {
  await client.query(
    `DELETE FROM engagement_sessions
      WHERE engagement_id = $1 AND slot_id IS NULL AND status = 'planned' AND date >= $2`,
    [engagementId, from],
  );
  for (const s of shifts) {
    await client.query(
      `INSERT INTO engagement_sessions (engagement_id, date, start_time, end_time) VALUES ($1, $2, $3, $4)`,
      [engagementId, s.date, s.start_time, s.end_time],
    );
  }
}

export async function setArchived(userId: string, id: string, archived: boolean) {
  if (!isUuid(id)) return false;
  const res = await sql<{ id: string }>(
    "UPDATE engagements SET archived = $3, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING id",
    [id, userId, archived],
  );
  return res.length > 0;
}

export async function deleteEngagement(userId: string, id: string) {
  if (!isUuid(id)) return false;
  const res = await sql<{ id: string }>("DELETE FROM engagements WHERE id = $1 AND user_id = $2 RETURNING id", [id, userId]);
  return res.length > 0;
}

/* ───────────────────────── Sessions ───────────────────────── */

export type SessionInput = {
  id: string | null;
  engagement_id: string;
  slot_id: string | null;
  date: string;
  start_time: string;
  end_time: string;
  status: SessionStatus;
  patient_count: number | null;
  hours: number | null;
  amount: number | null; // manual amount; null = calculate
  notes: string | null;
};

export function parseSessionInput(body: unknown): Parsed<SessionInput> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const id = typeof b.id === "string" && isUuid(b.id) ? b.id : null;
  if (typeof b.engagement_id !== "string" || !isUuid(b.engagement_id)) return { ok: false, error: "Choose an engagement" };
  const slot_id = typeof b.slot_id === "string" && isUuid(b.slot_id) ? b.slot_id : null;
  if (!isISODate(b.date)) return { ok: false, error: "Choose a date" };
  if (!isTime(b.start_time) || !isTime(b.end_time)) return { ok: false, error: "Set a start and end time" };
  if (b.start_time === b.end_time) return { ok: false, error: "Start and end time can’t be the same" };
  const status = (["planned", "done", "cancelled"] as const).find((s) => s === b.status) ?? "planned";

  const opt = (k: string, ok: (n: number) => boolean, msg: string): number | null | string => {
    if (b[k] === "" || b[k] == null) return null;
    const n = Number(b[k]);
    return Number.isFinite(n) && ok(n) ? n : msg;
  };
  const patient_count = opt("patient_count", (n) => Number.isInteger(n) && n >= 0 && n <= 1000, "Patients must be a whole number");
  const hours = opt("hours", (n) => n > 0 && n <= 24, "Hours must be between 0 and 24");
  const amount = opt("amount", (n) => n >= 0 && n < MAX_MONEY, "Amount must be a number");
  for (const v of [patient_count, hours, amount]) if (typeof v === "string") return { ok: false, error: v };

  return {
    ok: true,
    data: {
      id, engagement_id: b.engagement_id, slot_id, date: b.date, start_time: b.start_time, end_time: b.end_time,
      status,
      patient_count: patient_count as number | null,
      hours: hours === null ? null : Math.round((hours as number) * 100) / 100,
      amount: amount === null ? null : Math.round((amount as number) * 100) / 100,
      notes: typeof b.notes === "string" ? b.notes.trim().slice(0, 2000) || null : null,
    },
  };
}

/**
 * Creates or updates a session. A session on a planned slot is keyed by (slot, date);
 * a one-off shift by its id. When marked done, the earned amount is calculated with
 * today's rates and stored, so later rate changes don't rewrite history.
 */
export async function saveSession(userId: string, s: SessionInput): Promise<Parsed<{ id: string }>> {
  const e = await getEngagement(userId, s.engagement_id);
  if (!e) return { ok: false, error: "Engagement not found" };
  if (s.slot_id && !e.slots.some((x) => x.id === s.slot_id)) {
    // The slot may have been removed since; keep the link only if the session already exists.
    const existing = s.id && (await sqlOne("SELECT 1 FROM engagement_sessions WHERE id = $1 AND slot_id = $2", [s.id, s.slot_id]));
    if (!existing) return { ok: false, error: "That time slot no longer exists" };
  }
  if (e.kind === "chamber" && s.status === "done" && s.patient_count === null && s.amount === null) {
    return { ok: false, error: "How many patients did you see?" };
  }

  const amount = s.status === "done" ? (s.amount ?? sessionAmount(e, s, "actual")) : null;
  const cols = [s.start_time, s.end_time, s.status, s.patient_count, s.hours, amount, s.notes];

  if (s.id) {
    const row = await sqlOne<{ id: string }>(
      `UPDATE engagement_sessions x SET start_time = $3, end_time = $4, status = $5, patient_count = $6,
              hours = $7, amount = $8, notes = $9, date = $10, updated_at = now()
         FROM engagements e
        WHERE x.id = $1 AND x.engagement_id = e.id AND e.user_id = $2 AND e.id = $11
        RETURNING x.id`,
      [s.id, userId, ...cols, s.date, e.id],
    );
    return row ? { ok: true, data: row } : { ok: false, error: "Session not found" };
  }
  if (s.slot_id) {
    const row = await sqlOne<{ id: string }>(
      `INSERT INTO engagement_sessions (engagement_id, slot_id, date, start_time, end_time, status, patient_count, hours, amount, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (engagement_id, date, slot_id) WHERE slot_id IS NOT NULL DO UPDATE
         SET start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time, status = EXCLUDED.status,
             patient_count = EXCLUDED.patient_count, hours = EXCLUDED.hours, amount = EXCLUDED.amount,
             notes = EXCLUDED.notes, updated_at = now()
       RETURNING id`,
      [e.id, s.slot_id, s.date, ...cols],
    );
    return { ok: true, data: row! };
  }
  if (!activeOn(e, s.date)) return { ok: false, error: "That date is outside the engagement’s start and end dates" };
  const row = await sqlOne<{ id: string }>(
    `INSERT INTO engagement_sessions (engagement_id, date, start_time, end_time, status, patient_count, hours, amount, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [e.id, s.date, ...cols],
  );
  return { ok: true, data: row! };
}

/** Deletes a one-off shift, or resets a planned slot's day back to the plan. */
export async function deleteSession(userId: string, id: string) {
  if (!isUuid(id)) return false;
  const res = await sql<{ id: string }>(
    `DELETE FROM engagement_sessions x USING engagements e
      WHERE x.id = $1 AND x.engagement_id = e.id AND e.user_id = $2 RETURNING x.id`,
    [id, userId],
  );
  return res.length > 0;
}

/* ───────────────────────── Payments received ───────────────────────── */

/** Payments for one month's work, whenever they arrived. */
export async function listPayments(userId: string, ym: string) {
  return sql<Payment>(
    `SELECT p.id, p.engagement_id, e.name, e.color, e.currency, p.amount, p.received_on,
            to_char(p.for_month, 'YYYY-MM') AS for_month, p.notes
       FROM engagement_payments p JOIN engagements e ON e.id = p.engagement_id
      WHERE e.user_id = $1 AND p.for_month = $2
      ORDER BY p.received_on DESC, p.created_at DESC`,
    [userId, monthStart(ym)],
  );
}

export type PaymentInput = {
  id: string | null;
  engagement_id: string;
  amount: number;
  received_on: string;
  for_month: string;
  notes: string | null;
};

export function parsePaymentInput(body: unknown, today: string): Parsed<PaymentInput> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  if (b.id != null && !(typeof b.id === "string" && isUuid(b.id))) return { ok: false, error: "Payment not found" };
  if (typeof b.engagement_id !== "string" || !isUuid(b.engagement_id)) return { ok: false, error: "Choose who paid you" };
  const amount = b.amount === "" || b.amount == null ? NaN : Math.round(Number(b.amount) * 100) / 100;
  if (!(amount > 0 && amount < MAX_MONEY)) return { ok: false, error: "Enter the amount you received" };
  if (!isISODate(b.received_on)) return { ok: false, error: "Enter the date as dd/mm/yyyy" };
  // One day of slack: the user's timezone may already be on tomorrow's date.
  if (b.received_on > addDays(today, 1)) return { ok: false, error: "The date received can’t be in the future" };
  if (!isMonth(b.for_month)) return { ok: false, error: "Choose the month this payment is for" };
  return {
    ok: true,
    data: {
      id: b.id ?? null, engagement_id: b.engagement_id, amount, received_on: b.received_on, for_month: b.for_month,
      notes: typeof b.notes === "string" ? b.notes.trim().slice(0, 2000) || null : null,
    },
  };
}

export async function savePayment(userId: string, p: PaymentInput): Promise<Parsed<{ id: string }>> {
  const values = [userId, p.engagement_id, p.amount, p.received_on, monthStart(p.for_month), p.notes];
  if (p.id) {
    // Both the payment's current engagement and the new one must be the user's.
    const row = await sqlOne<{ id: string }>(
      `UPDATE engagement_payments p
          SET engagement_id = n.id, amount = $3, received_on = $4, for_month = $5, notes = $6, updated_at = now()
         FROM engagements o, engagements n
        WHERE p.id = $7 AND o.id = p.engagement_id AND o.user_id = $1 AND n.id = $2 AND n.user_id = $1
        RETURNING p.id`,
      [...values, p.id],
    );
    return row ? { ok: true, data: row } : { ok: false, error: "Payment not found" };
  }
  const row = await sqlOne<{ id: string }>(
    `INSERT INTO engagement_payments (engagement_id, amount, received_on, for_month, notes)
     SELECT e.id, $3, $4, $5, $6 FROM engagements e WHERE e.id = $2 AND e.user_id = $1
     RETURNING id`,
    values,
  );
  return row ? { ok: true, data: row } : { ok: false, error: "Engagement not found" };
}

export async function deletePayment(userId: string, id: string) {
  if (!isUuid(id)) return false;
  const res = await sql<{ id: string }>(
    `DELETE FROM engagement_payments p USING engagements e
      WHERE p.id = $1 AND p.engagement_id = e.id AND e.user_id = $2 RETURNING p.id`,
    [id, userId],
  );
  return res.length > 0;
}
