/**
 * Earnings: types, date helpers and money maths shared by server and client.
 * No database access here — see earnings.ts for that.
 */

/* ───────────────────────── Types ───────────────────────── */

export type Kind = "chamber" | "hourly" | "salary" | "ot";
export type SessionStatus = "planned" | "done" | "cancelled";

export const KINDS: { value: Kind; label: string; short: string; hint: string }[] = [
  { value: "chamber", label: "Chamber", short: "Chamber", hint: "Private practice, paid per patient" },
  { value: "hourly", label: "Hourly duty", short: "Hourly", hint: "Shifts at a hospital or clinic" },
  { value: "salary", label: "Monthly salary", short: "Salary", hint: "Fixed pay every month" },
  { value: "ot", label: "OT", short: "OT", hint: "Paid by the hour, or a fixed fee each time" },
];
export const kindLabel = (k: string) => KINDS.find((x) => x.value === k)?.label ?? k;

export const COLORS = ["#ffc20e", "#0a0a0a", "#2e7d32", "#1565c0", "#c62828", "#6a1b9a", "#ef6c00", "#00838f"];

export const WEEKDAYS = [
  { value: 1, short: "Mon", letter: "M" },
  { value: 2, short: "Tue", letter: "T" },
  { value: 3, short: "Wed", letter: "W" },
  { value: 4, short: "Thu", letter: "T" },
  { value: 5, short: "Fri", letter: "F" },
  { value: 6, short: "Sat", letter: "S" },
  { value: 7, short: "Sun", letter: "S" },
];

export const DEFAULT_CURRENCY = "INR";

export type Slot = { id: string; weekday: number; start_time: string; end_time: string };

/** The fields needed to plan and price work. */
export type EngagementRates = {
  id: string;
  kind: Kind;
  name: string;
  color: string;
  currency: string;
  fee_per_patient: number | null;
  commission_type: "percent" | "fixed" | null;
  commission_value: number | null;
  expected_patients: number | null;
  hourly_rate: number | null;
  ot_pay_mode: "hourly" | "fixed" | null;
  fixed_fee: number | null;
  monthly_salary: number | null;
};

export type Engagement = EngagementRates & {
  location: string | null;
  start_date: string;
  end_date: string | null;
  is_recurring: boolean;
  parent_id: string | null;
  notes: string | null;
  archived: boolean;
  slots: Slot[];
};

export type Session = {
  id: string;
  engagement_id: string;
  slot_id: string | null;
  date: string;
  start_time: string;
  end_time: string;
  status: SessionStatus;
  patient_count: number | null;
  hours: number | null;
  amount: number | null;
  notes: string | null;
};

/** Money received for an engagement, for one month's work. */
export type Payment = {
  id: string;
  engagement_id: string;
  name: string;
  color: string;
  currency: string;
  amount: number;
  received_on: string;
  /** YYYY-MM */
  for_month: string;
  notes: string | null;
};

/** One block of work on one day: a planned slot, possibly with saved actuals, or a one-off shift. */
export type Occurrence = {
  key: string;
  engagement_id: string;
  slot_id: string | null;
  session_id: string | null;
  date: string;
  start_time: string;
  end_time: string;
  status: SessionStatus;
  patient_count: number | null;
  hours: number | null;
  notes: string | null;
  /** Earned so far (done sessions only). */
  earned: number;
  /** Expected amount: actual when done, estimate when planned, 0 when cancelled. */
  projected: number;
  /** Names of other engagements booked at the same time. */
  overlaps: string[];
};

/* ───────────────────────── Dates & times ───────────────────────── */

const DAY = 864e5;
const toUTC = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const fromUTC = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isISODate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s)) && fromUTC(toUTC(s)) === s;
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export const addDays = (iso: string, n: number) => fromUTC(toUTC(iso) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / DAY);
/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const isoWeekday = (iso: string) => ((new Date(toUTC(iso)).getUTCDay() + 6) % 7) + 1;
export const weekStart = (iso: string) => addDays(iso, 1 - isoWeekday(iso));

export const monthOf = (iso: string) => iso.slice(0, 7);
export const monthStart = (ym: string) => `${ym}-01`;
export const monthEnd = (ym: string) => addDays(monthStart(addMonths(ym, 1)), -1);
export function addMonths(ym: string, n: number) {
  const total = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
/** Length of a time range in minutes; an end at or before the start runs past midnight. */
export const durationMin = (start: string, end: string) => {
  const d = minutes(end) - minutes(start);
  return d > 0 ? d : d + 1440;
};
export const durationHours = (start: string, end: string) => durationMin(start, end) / 60;
export const crossesMidnight = (start: string, end: string) => minutes(end) <= minutes(start);

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type DayFormat = { weekday?: "short" | "long"; day?: "numeric"; month?: "short" | "long"; year?: "numeric" };

/**
 * "Mon 14 Dec", "Monday 14 December 2026"… Built by hand rather than with
 * toLocaleDateString, whose output differs between Node and browsers (ICU data)
 * and would make server and client render different text.
 */
export function formatDay(iso: string, opts: DayFormat = { weekday: "short", day: "numeric", month: "short" }) {
  const parts: string[] = [];
  if (opts.weekday) {
    const name = DAY_NAMES[isoWeekday(iso) - 1];
    parts.push(opts.weekday === "short" ? name.slice(0, 3) : name);
  }
  if (opts.day) parts.push(String(+iso.slice(8, 10)));
  if (opts.month) {
    const name = MONTH_NAMES[+iso.slice(5, 7) - 1];
    parts.push(opts.month === "short" ? name.slice(0, 3) : name);
  }
  if (opts.year) parts.push(iso.slice(0, 4));
  return parts.join(" ");
}
export const formatMonth = (ym: string) => `${MONTH_NAMES[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const formatTimeRange = (start: string, end: string) =>
  `${start}–${end}${crossesMidnight(start, end) ? " (+1)" : ""}`;
export const formatHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)} h`;

/* ───────────────────────── Money ───────────────────────── */

export function formatMoney(amount: number, currency = DEFAULT_CURRENCY) {
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(whole ? 0 : 2)} ${currency}`;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the doctor keeps per chamber patient after the chamber's commission. */
export function netPerPatient(e: EngagementRates) {
  const fee = e.fee_per_patient ?? 0;
  const c = e.commission_value ?? 0;
  const cut = e.commission_type === "fixed" ? c : (fee * c) / 100;
  return round2(Math.max(0, fee - cut));
}

/** Short description of how an engagement pays, e.g. "₹500/patient · 20% commission". */
export function rateSummary(e: EngagementRates) {
  const m = (n: number | null) => formatMoney(n ?? 0, e.currency);
  switch (e.kind) {
    case "chamber": {
      const c = e.commission_value ?? 0;
      const cut = !c ? "" : e.commission_type === "fixed" ? ` · ${m(c)} commission` : ` · ${c}% commission`;
      return `${m(e.fee_per_patient)}/patient${cut}`;
    }
    case "hourly":
      return `${m(e.hourly_rate)}/hour`;
    case "salary":
      return `${m(e.monthly_salary)}/month`;
    case "ot":
      return e.ot_pay_mode === "fixed" ? `${m(e.fixed_fee)} each` : `${m(e.hourly_rate)}/hour`;
  }
}

type Work = {
  status: SessionStatus;
  start_time: string;
  end_time: string;
  patient_count: number | null;
  hours: number | null;
};

/**
 * Amount for one session. "actual" uses what was logged (0 patients if not logged);
 * "estimate" falls back to expected patients. Salary is paid monthly, not per session.
 */
export function sessionAmount(e: EngagementRates, w: Work, mode: "actual" | "estimate") {
  if (w.status === "cancelled") return 0;
  const hours = w.hours ?? durationHours(w.start_time, w.end_time);
  switch (e.kind) {
    case "chamber": {
      const patients = w.patient_count ?? (mode === "estimate" ? (e.expected_patients ?? 0) : 0);
      return round2(patients * netPerPatient(e));
    }
    case "hourly":
      return round2(hours * (e.hourly_rate ?? 0));
    case "ot":
      return e.ot_pay_mode === "fixed" ? (e.fixed_fee ?? 0) : round2(hours * (e.hourly_rate ?? 0));
    case "salary":
      return 0;
  }
}

/** Is the engagement active on this day? */
export const activeOn = (e: { start_date: string; end_date: string | null }, iso: string) =>
  e.start_date <= iso && (!e.end_date || iso <= e.end_date);

/** Salary for a month, prorated by the days the engagement is active. Earned counts days up to today. */
export function salaryForMonth(e: Engagement, ym: string, today: string) {
  if (e.kind !== "salary" || !e.monthly_salary) return { projected: 0, earned: 0 };
  const first = monthStart(ym);
  const last = monthEnd(ym);
  const days = daysBetween(first, last) + 1;
  const from = e.start_date > first ? e.start_date : first;
  const to = e.end_date && e.end_date < last ? e.end_date : last;
  if (from > to) return { projected: 0, earned: 0 };
  const active = daysBetween(from, to) + 1;
  const elapsedTo = today < to ? today : to;
  const elapsed = elapsedTo < from ? 0 : daysBetween(from, elapsedTo) + 1;
  return {
    projected: round2((e.monthly_salary * active) / days),
    earned: round2((e.monthly_salary * elapsed) / days),
  };
}

/* ───────────────────────── Calendar ───────────────────────── */

/**
 * Builds every block of work between `from` and `to` (inclusive): planned weekly
 * slots, overlaid with saved sessions, plus one-off shifts. Sorted by date and time.
 */
export function expand(engagements: Engagement[], sessions: Session[], from: string, to: string): Occurrence[] {
  const byId = new Map(engagements.map((e) => [e.id, e]));
  const bySlotDay = new Map<string, Session>();
  const oneOffs: Session[] = [];
  for (const s of sessions) {
    if (s.date < from || s.date > to || !byId.has(s.engagement_id)) continue;
    if (s.slot_id) bySlotDay.set(`${s.slot_id}|${s.date}`, s);
    else oneOffs.push(s);
  }

  const out: Occurrence[] = [];
  const push = (e: Engagement, date: string, slotId: string | null, start: string, end: string, s?: Session) => {
    const w: Work = {
      status: s?.status ?? "planned",
      start_time: s?.start_time ?? start,
      end_time: s?.end_time ?? end,
      patient_count: s?.patient_count ?? null,
      hours: s?.hours ?? null,
    };
    const done = w.status === "done";
    const actual = done ? (s?.amount ?? sessionAmount(e, w, "actual")) : 0;
    out.push({
      key: s ? s.id : `${slotId}|${date}`,
      engagement_id: e.id,
      slot_id: slotId,
      session_id: s?.id ?? null,
      date,
      ...w,
      notes: s?.notes ?? null,
      earned: actual,
      projected: done ? actual : sessionAmount(e, w, "estimate"),
      overlaps: [],
    });
  };

  const used = new Set<string>();
  for (const e of engagements) {
    if (!e.is_recurring || !e.slots.length) continue;
    const first = e.start_date > from ? e.start_date : from;
    const last = e.end_date && e.end_date < to ? e.end_date : to;
    for (let d = first; d <= last; d = addDays(d, 1)) {
      const wd = isoWeekday(d);
      for (const slot of e.slots) {
        if (slot.weekday !== wd) continue;
        const s = bySlotDay.get(`${slot.id}|${d}`);
        if (s) used.add(s.id);
        push(e, d, slot.id, slot.start_time, slot.end_time, s);
      }
    }
  }
  // One-off shifts, and saved sessions whose slot no longer falls on that day
  // (slot moved, engagement ended early, made non-recurring): what was logged still counts.
  for (const s of [...oneOffs, ...[...bySlotDay.values()].filter((s) => !used.has(s.id))]) {
    push(byId.get(s.engagement_id)!, s.date, s.slot_id, s.start_time, s.end_time, s);
  }

  out.sort((a, b) => (a.date === b.date ? minutes(a.start_time) - minutes(b.start_time) : a.date < b.date ? -1 : 1));
  markOverlaps(out, byId);
  return out;
}

/** Absolute minutes since `origin`, so overnight blocks compare correctly. */
function interval(o: { date: string; start_time: string; end_time: string }, origin: string) {
  const start = daysBetween(origin, o.date) * 1440 + minutes(o.start_time);
  return [start, start + durationMin(o.start_time, o.end_time)] as const;
}

type Block = { date: string; start_time: string; end_time: string; status: SessionStatus; engagement_id: string };

/** Pairs of blocks (from different engagements) that overlap in time. Cancelled blocks never clash. */
export function overlappingPairs<A extends Block, B extends Block>(a: A[], b: B[], same = false) {
  const origin = "2000-01-01";
  const pairs: [A, B][] = [];
  const live = (x: Block) => x.status !== "cancelled";
  const ib = b.filter(live).map((x) => [x, interval(x, origin)] as const);
  a.filter(live).forEach((x, i) => {
    const [s1, e1] = interval(x, origin);
    ib.forEach(([y, [s2, e2]], j) => {
      if (same && j <= i) return;
      if (x.engagement_id !== y.engagement_id && s1 < e2 && s2 < e1) pairs.push([x, y]);
    });
  });
  return pairs;
}

function markOverlaps(list: Occurrence[], byId: Map<string, Engagement>) {
  // Only compare blocks within a day of each other: sort is by date, so a sliding window is enough.
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length && daysBetween(list[i].date, list[j].date) <= 1; j++) {
      const [x, y] = [list[i], list[j]];
      const ex = byId.get(x.engagement_id)!;
      const ey = byId.get(y.engagement_id)!;
      if (ex.parent_id === ey.id || ey.parent_id === ex.id) continue; // OT inside its own hospital's hours
      if (overlappingPairs([x], [y]).length) {
        x.overlaps.push(ey.name);
        y.overlaps.push(ex.name);
      }
    }
  }
}

/* ───────────────────────── Summaries ───────────────────────── */

export type EngagementTotal = {
  engagement: Engagement;
  earned: number;
  projected: number;
  sessions: number;
  done: number;
  toLog: number;
};

/** Per-engagement and per-currency totals for a month. `occurrences` must cover the month. */
export function summarizeMonth(engagements: Engagement[], occurrences: Occurrence[], ym: string, today: string) {
  const rows = new Map<string, EngagementTotal>();
  const row = (e: Engagement) => {
    let r = rows.get(e.id);
    if (!r) rows.set(e.id, (r = { engagement: e, earned: 0, projected: 0, sessions: 0, done: 0, toLog: 0 }));
    return r;
  };
  const byId = new Map(engagements.map((e) => [e.id, e]));

  for (const o of occurrences) {
    if (monthOf(o.date) !== ym) continue;
    const e = byId.get(o.engagement_id);
    if (!e) continue;
    const r = row(e);
    if (o.status !== "cancelled") r.sessions++;
    if (o.status === "done") r.done++;
    if (needsLogging(e, o, today)) r.toLog++;
    r.earned += o.earned;
    r.projected += o.projected;
  }
  for (const e of engagements) {
    if (e.kind !== "salary") continue;
    const s = salaryForMonth(e, ym, today);
    if (!s.projected && !rows.has(e.id)) continue;
    const r = row(e);
    r.earned += s.earned;
    r.projected += s.projected;
  }

  const list = [...rows.values()]
    .map((r) => ({ ...r, earned: round2(r.earned), projected: round2(r.projected) }))
    .sort((a, b) => b.projected - a.projected);

  const totals = new Map<string, { earned: number; projected: number }>();
  for (const r of list) {
    const t = totals.get(r.engagement.currency) ?? { earned: 0, projected: 0 };
    t.earned = round2(t.earned + r.earned);
    t.projected = round2(t.projected + r.projected);
    totals.set(r.engagement.currency, t);
  }
  return {
    rows: list,
    totals: [...totals.entries()].map(([currency, t]) => ({ currency, ...t })),
  };
}

/**
 * What was received for a month and what is still due. Due is worked out per engagement,
 * so one that paid extra doesn't hide another that hasn't paid. `payments` must be the month's.
 */
export function summarizePayments(rows: EngagementTotal[], payments: Payment[]) {
  const received = new Map<string, number>();
  const totals = new Map<string, { received: number; due: number }>();
  const total = (currency: string) => {
    let t = totals.get(currency);
    if (!t) totals.set(currency, (t = { received: 0, due: 0 }));
    return t;
  };
  for (const p of payments) {
    received.set(p.engagement_id, round2((received.get(p.engagement_id) ?? 0) + p.amount));
    const t = total(p.currency);
    t.received = round2(t.received + p.amount);
  }
  const due = new Map<string, number>();
  for (const r of rows) {
    const d = round2(Math.max(0, r.earned - (received.get(r.engagement.id) ?? 0)));
    due.set(r.engagement.id, d);
    const t = total(r.engagement.currency);
    t.due = round2(t.due + d);
  }
  return { received, due, totals };
}

/** A past block still marked planned, on an engagement that is paid per session. */
export const needsLogging = (e: { kind: Kind }, o: Occurrence, today: string, now?: Now) =>
  e.kind !== "salary" && o.status === "planned" && (now ? hasEnded(o, now) : o.date < today);

/** How far back an unlogged session is still shown as waiting to be logged. */
export const LOG_LOOKBACK_DAYS = 31;

/** A moment in the user's own timezone: a date and minutes since its midnight. */
export type Now = { date: string; min: number };
const EPOCH = "2000-01-01";
/** Minutes since EPOCH, so a date + time can be compared across days. */
export const stamp = (date: string, min: number) => daysBetween(EPOCH, date) * 1440 + min;
/** Start and end of an occurrence as stamps; a range ending at or before its start ends the next day. */
export function occurrenceSpan(o: Pick<Occurrence, "date" | "start_time" | "end_time">) {
  const start = stamp(o.date, minutes(o.start_time));
  return { start, end: start + durationMin(o.start_time, o.end_time) };
}
export const hasEnded = (o: Pick<Occurrence, "date" | "start_time" | "end_time">, now: Now) =>
  occurrenceSpan(o).end <= stamp(now.date, now.min);

/** Planned work in progress at this moment. Done and cancelled sessions are over, whatever their hours say. */
export function isRunning(o: Pick<Occurrence, "date" | "start_time" | "end_time" | "status">, now: Now) {
  const { start, end } = occurrenceSpan(o);
  const t = stamp(now.date, now.min);
  return o.status === "planned" && start <= t && t < end;
}

/** Minutes as "45 min", "3 h" or "2 h 10 min". */
export function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(" ");
}

/** The next planned date of an engagement that has sessions; null when none is coming up. */
export type NextDates = Map<string, string | null>;

/**
 * e.g. ["Mon, Thu · 17:00–20:00", "Sat · 10:00–13:00"], or for specific dates
 * ["Next: 26 Dec"], ["No upcoming dates"] or ["No dates added"].
 */
export function scheduleSummary(e: Pick<Engagement, "id" | "is_recurring" | "slots" | "archived">, nextDates: NextDates, today: string) {
  if (!e.is_recurring) {
    if (e.archived) return ["Specific dates"];
    const next = nextDates.get(e.id);
    if (next === undefined) return ["No dates added"];
    if (next === null) return ["No upcoming dates"];
    const sameYear = next.slice(0, 4) === today.slice(0, 4);
    return [`Next: ${formatDay(next, { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" })}`];
  }
  const groups = new Map<string, number[]>();
  for (const s of e.slots) {
    const k = formatTimeRange(s.start_time, s.end_time);
    groups.set(k, [...(groups.get(k) ?? []), s.weekday]);
  }
  return [...groups.entries()].map(([time, days]) => {
    const names = days.sort().map((d) => WEEKDAYS[d - 1].short);
    return `${days.length === 7 ? "Every day" : names.join(", ")} · ${time}`;
  });
}
