export type DocStatus = "expired" | "expiring" | "valid" | "pending" | "none";

/** Today as YYYY-MM-DD in the server/browser local timezone. */
export function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function daysBetween(fromISO: string, toISO: string) {
  return Math.round((Date.parse(toISO) - Date.parse(fromISO)) / 864e5);
}

export function docStatus(doc: {
  expiry_date: string | null;
  valid_from: string | null;
  remind_days: number;
}): { status: DocStatus; label: string; days?: number } {
  const today = todayISO();
  if (doc.valid_from && doc.valid_from > today) {
    return { status: "pending", label: `Valid from ${formatDate(doc.valid_from)}` };
  }
  if (!doc.expiry_date) return { status: "none", label: "No expiry" };
  const days = daysBetween(today, doc.expiry_date);
  if (days < 0) return { status: "expired", label: `Expired ${plural(-days, "day")} ago`, days };
  if (days === 0) return { status: "expiring", label: "Expires today", days };
  if (days <= doc.remind_days) return { status: "expiring", label: `Expires in ${plural(days, "day")}`, days };
  return { status: "valid", label: `Valid until ${formatDate(doc.expiry_date)}`, days };
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** dd/mm/yyyy. Accepts "YYYY-MM-DD" (no timezone shift) or a Date / timestamp. */
export function formatDate(iso: string | Date | null | undefined) {
  if (!iso) return "—";
  if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "dd/mm/yyyy" → "YYYY-MM-DD", or null if it isn't a real date. */
export function parseDMY(text: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const iso = `${m[3]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? iso : null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
