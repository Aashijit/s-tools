import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/admin", label: "Dashboard", key: "dashboard" },
  { href: "/admin/users", label: "Users", key: "users" },
  { href: "/admin/audit", label: "Audit log", key: "audit" },
] as const;

/** Rendered by each admin page after the admin check, so non-admins never see it. */
export function AdminNav({ current }: { current: (typeof NAV)[number]["key"] | null }) {
  return (
    <header className="sticky top-0 z-20 -mx-5 mb-6 border-b-2 border-line bg-paper/95 px-5 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="flex min-h-14 items-center gap-3">
        <span className="rounded-full bg-ink px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-sun">Admin</span>
        <span className="flex-1 text-sm text-mute">Read-only · every view is logged</span>
        <Link href="/" className="text-sm font-semibold underline underline-offset-4">Back to app</Link>
      </div>
      <nav className="-mb-0.5 flex gap-1 overflow-x-auto" aria-label="Admin">
        {NAV.map((n) => (
          <Link
            key={n.key}
            href={n.href}
            aria-current={current === n.key ? "page" : undefined}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold ${current === n.key ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink"}`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-mute">
      {items.map((c, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>/</span>}
          {c.href ? <Link href={c.href} className="font-semibold text-ink underline-offset-4 hover:underline">{c.label}</Link> : <span>{c.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function StatTile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-mute">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-sm text-mute">{sub}</p>}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">{children}</h2>;
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * One series of weekly counts as bars. Bars are the brand's deep sunflower (below 3:1 on
 * white), so the latest value is labelled and every value is in the table view.
 */
export function WeeklyBars({ title, unit, points }: { title: string; unit: string; points: { week: string; value: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const last = points[points.length - 1];
  return (
    <figure className="card p-5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <span className="shrink-0 whitespace-nowrap text-sm text-mute">last 12 weeks</span>
      </figcaption>
      <div className="mt-4 flex h-36 items-end gap-0.5 border-b-2 border-line" role="img" aria-label={`${title}: ${points.map((p) => `${p.value} in week of ${shortDate(p.week)}`).join(", ")}`}>
        {points.map((p, i) => {
          const isLast = i === points.length - 1;
          // Keep the tooltip inside the card: anchor it to the bar's outer side.
          const anchor = i < points.length / 2 ? "left-0" : "right-0";
          return (
            <div key={p.week} tabIndex={0} className="group relative flex h-full flex-1 flex-col items-center justify-end outline-none">
              {isLast && <span className="mb-1 text-xs font-bold tabular-nums">{p.value}</span>}
              <div
                className="w-full max-w-7 rounded-t bg-sun-deep transition group-hover:bg-ink group-focus:bg-ink"
                style={{ height: p.value ? `${Math.max(4, (p.value / max) * 100)}%` : "0" }}
              />
              <span className={`pointer-events-none absolute bottom-full ${anchor} z-10 mb-1 hidden whitespace-nowrap rounded-xl bg-ink px-2.5 py-1.5 text-xs text-paper group-hover:block group-focus:block`}>
                Week of {shortDate(p.week)}: <b className="tabular-nums">{p.value}</b> {unit}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-mute">
        <span>{points[0] && shortDate(points[0].week)}</span>
        <span>{last && `Week of ${shortDate(last.week)}`}</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-mute">Show as table</summary>
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-mute"><th className="py-1 font-semibold">Week of</th><th className="py-1 text-right font-semibold">{unit}</th></tr></thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.week} className="border-t border-line"><td className="py-1">{shortDate(p.week)}</td><td className="py-1 text-right tabular-nums">{p.value}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
