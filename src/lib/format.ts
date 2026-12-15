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

export function formatDate(iso: string | Date | null | undefined) {
  if (!iso) return "—";
  const d = typeof iso === "string" && iso.length === 10 ? new Date(iso + "T00:00:00") : new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
