import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav, Crumbs, SectionTitle } from "@/components/admin/AdminBits";
import { Bar } from "@/components/Skeleton";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { listEngagements, loadCalendar, nextDates } from "@/lib/earnings";
import {
  addMonths, formatMoney, formatMonth, isMonth, kindLabel, monthEnd, monthOf, monthStart,
  rateSummary, scheduleSummary, summarizeMonth,
} from "@/lib/earnings-core";
import { formatDate, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Admin · Earnings" };

export default function AdminEarningsPage(props: PageProps<"/admin/users/[id]/earnings">) {
  return (
    <Suspense fallback={<div className="space-y-4 pt-24"><Bar className="h-32 w-full rounded-3xl" /><Bar className="h-48 w-full rounded-3xl" /></div>}>
      <EarningsView {...props} />
    </Suspense>
  );
}

async function EarningsView({ params, searchParams }: PageProps<"/admin/users/[id]/earnings">) {
  const admin = await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const owner = await getAdminUser(id);
  if (!owner) notFound();
  const today = todayISO();
  const current = monthOf(today);
  const ym = isMonth(sp.month) ? sp.month : current;
  const [{ engagements, occurrences }, all, dates] = await Promise.all([
    loadCalendar(owner.id, monthStart(ym), monthEnd(ym)),
    listEngagements(owner.id),
    nextDates(owner.id, today),
  ]);
  await logAdminView(admin, "view_earnings", owner.id);
  const { rows, totals } = summarizeMonth(engagements, occurrences, ym, today);
  const here = `/admin/users/${owner.id}/earnings`;

  return (
    <>
      <AdminNav current="users" />
      <Crumbs items={[{ href: "/admin/users", label: "Users" }, { href: `/admin/users/${owner.id}`, label: owner.name }, { label: "Earnings" }]} />
      <div className="space-y-7">
        <nav className="flex items-center justify-between" aria-label="Month">
          <Link href={`${here}?month=${addMonths(ym, -1)}`} className="btn btn-ghost btn-icon" aria-label="Previous month"><ChevronLeft /></Link>
          <div className="text-center">
            <p className="text-lg font-bold">{formatMonth(ym)}</p>
            {ym !== current && <Link href={here} className="text-sm font-semibold text-mute underline">Back to this month</Link>}
          </div>
          <Link href={`${here}?month=${addMonths(ym, 1)}`} className="btn btn-ghost btn-icon" aria-label="Next month"><ChevronRight /></Link>
        </nav>

        {totals.length === 0 ? (
          <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">Nothing planned or earned in {formatMonth(ym)}.</p>
        ) : (
          totals.map((t) => (
            <section key={t.currency} className="rounded-3xl bg-ink p-6 text-paper">
              <p className="text-sm text-paper/70">Earned</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">{formatMoney(t.earned, t.currency)}</p>
              <p className="mt-2 text-sm text-paper/70">of about <span className="font-semibold text-paper">{formatMoney(t.projected, t.currency)}</span> planned</p>
            </section>
          ))
        )}

        {rows.length > 0 && (
          <section>
            <SectionTitle>By engagement · {formatMonth(ym)}</SectionTitle>
            <ul className="card divide-y-2 divide-line">
              {rows.map((r) => (
                <li key={r.engagement.id} className="flex items-center gap-3 px-5 py-4">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.engagement.color }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.engagement.name}</span>
                    <span className="block text-xs text-mute">
                      {kindLabel(r.engagement.kind)}
                      {r.engagement.kind !== "salary" && ` · ${r.done}/${r.sessions} done`}
                      {r.toLog > 0 && ` · ${r.toLog} not logged`}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold">{formatMoney(r.earned, r.engagement.currency)}</span>
                    {r.projected !== r.earned && <span className="block text-xs text-mute">of ~{formatMoney(r.projected, r.engagement.currency)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <SectionTitle>All engagements · {all.length}</SectionTitle>
          {all.length === 0 ? (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No engagements.</p>
          ) : (
            <ul className="card divide-y-2 divide-line">
              {all.map((e) => (
                <li key={e.id} className="flex gap-3 px-5 py-4">
                  <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: e.color }} aria-hidden />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block text-base font-semibold">{e.name}{e.archived && <span className="font-normal text-mute"> · archived</span>}</span>
                    <span className="block text-mute">{kindLabel(e.kind)} · {rateSummary(e)}</span>
                    <span className="block text-mute">{scheduleSummary(e, dates, today).join(" · ")}</span>
                    <span className="block text-mute">From {formatDate(e.start_date)}{e.end_date ? ` to ${formatDate(e.end_date)}` : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
