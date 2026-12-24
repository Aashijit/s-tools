import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Bar } from "@/components/Skeleton";
import { Agenda, type AgendaDay } from "@/components/earnings/Agenda";
import { Payments, ReceivedPaymentButton } from "@/components/earnings/Payments";
import { CalendarIcon, ChevronLeft, ChevronRight, ListIcon, PlusIcon, WalletIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { listEngagements, listPayments, loadCalendar } from "@/lib/earnings";
import {
  LOG_LOOKBACK_DAYS, addDays, addMonths, formatMoney, formatMonth, isMonth, kindLabel, monthEnd, monthOf, monthStart,
  needsLogging, summarizeMonth, summarizePayments, type Occurrence,
} from "@/lib/earnings-core";
import { todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Earnings" };

export default function EarningsPage({ searchParams }: PageProps<"/earnings">) {
  return (
    <>
      <PageHeader
        title="Earnings"
        action={
          <Link href="/earnings/engagements/new" className="btn btn-sun min-h-11 px-4 text-sm">
            <PlusIcon size={18} strokeWidth={2.5} /> New
          </Link>
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function groupByDay(items: Occurrence[]): AgendaDay[] {
  const days = new Map<string, Occurrence[]>();
  for (const o of items) days.set(o.date, [...(days.get(o.date) ?? []), o]);
  return [...days.entries()].map(([date, list]) => ({ date, items: list }));
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/earnings">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const current = monthOf(today);
  const ym = isMonth(sp.month) ? sp.month : current;

  const first = monthStart(ym);
  const last = monthEnd(ym);
  const lookback = addDays(today, -LOG_LOOKBACK_DAYS);
  const [{ engagements, occurrences }, all, payments] = await Promise.all([
    loadCalendar(user.id, first < lookback ? first : lookback, last > today ? last : today),
    listEngagements(user.id), // archived ones too: they may still owe money
    listPayments(user.id, ym),
  ]);

  if (!all.length) return <Empty />;

  const byId = new Map(engagements.map((e) => [e.id, e]));
  const { rows, totals } = summarizeMonth(engagements, occurrences, ym, today);
  const paid = summarizePayments(rows, payments);
  // A currency can have payments but no work this month (e.g. paid in advance).
  const cards = [...totals];
  for (const currency of paid.totals.keys()) {
    if (!cards.some((t) => t.currency === currency)) cards.push({ currency, earned: 0, projected: 0 });
  }
  if (!cards.length) cards.push({ currency: all[0].currency, earned: 0, projected: 0 });
  const payers = all.map((e) => ({
    id: e.id, name: e.name, currency: e.currency, archived: e.archived, due: paid.due.get(e.id) ?? 0,
  }));
  const toLog = occurrences.filter((o) => o.date >= lookback && needsLogging(byId.get(o.engagement_id)!, o, today));
  const todays = occurrences.filter((o) => o.date === today);

  return (
    <div className="space-y-7">
      {/* Month switcher */}
      <nav className="flex items-center justify-between" aria-label="Month">
        <Link href={`/earnings?month=${addMonths(ym, -1)}`} className="btn btn-ghost btn-icon" aria-label="Previous month"><ChevronLeft /></Link>
        <div className="text-center">
          <p className="text-lg font-bold">{formatMonth(ym)}</p>
          {ym !== current && <Link href="/earnings" className="text-sm font-semibold text-mute underline">Back to this month</Link>}
        </div>
        <Link href={`/earnings?month=${addMonths(ym, 1)}`} className="btn btn-ghost btn-icon" aria-label="Next month"><ChevronRight /></Link>
      </nav>

      {/* Totals, one card per currency */}
      {cards.map((t) => {
        const { received, due } = paid.totals.get(t.currency) ?? { received: 0, due: 0 };
        const pct = t.projected > 0 ? Math.min(100, Math.round((t.earned / t.projected) * 100)) : 0;
        return (
          <section key={t.currency} className="rounded-3xl bg-ink p-6 text-paper">
            <p className="text-sm text-paper/70">{ym < current ? "Earned" : "Earned so far"}</p>
            <p className="mt-1 text-4xl font-bold tracking-tight">{formatMoney(t.earned, t.currency)}</p>
            {ym >= current && (
              <>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-paper/15" aria-hidden>
                  <div className="h-full rounded-full bg-sun" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-sm text-paper/70">
                  of about <span className="font-semibold text-paper">{formatMoney(t.projected, t.currency)}</span> planned this month
                </p>
              </>
            )}
            {(received > 0 || due > 0) && (
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-paper/15 pt-4">
                <div>
                  <dt className="text-sm text-paper/70">Received</dt>
                  <dd className="text-lg font-bold">{formatMoney(received, t.currency)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-paper/70">Still to receive</dt>
                  <dd className="text-lg font-bold">{formatMoney(due, t.currency)}</dd>
                </div>
              </dl>
            )}
          </section>
        );
      })}

      <Payments key={ym} month={ym} payments={payments} engagements={payers} />

      {/* Needs logging */}
      {ym === current && toLog.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wider text-mute">Waiting to be logged · {toLog.length}</h2>
          <p className="mb-3 text-sm text-mute">Tap one to add patients or hours, or mark it cancelled.</p>
          <Agenda days={groupByDay(toLog.slice(0, 12))} engagements={engagements} today={today} canAdd={false} />
          {toLog.length > 12 && (
            <Link href={`/earnings/calendar?view=week&date=${toLog[12].date}`} className="btn btn-outline mt-3 w-full">
              See {toLog.length - 12} more in the calendar
            </Link>
          )}
        </section>
      )}

      {/* Today */}
      {ym === current && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Today</h2>
          {todays.length ? (
            <Agenda days={[{ date: today, items: todays }]} engagements={engagements} today={today} dayHeaders={false} />
          ) : (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">Nothing booked today.</p>
          )}
        </section>
      )}

      {/* Breakdown */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">By engagement</h2>
        {rows.length === 0 ? (
          <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">Nothing planned in {formatMonth(ym)}.</p>
        ) : (
          <ul className="card divide-y-2 divide-line">
            {rows.map((r) => (
              <li key={r.engagement.id}>
                <Link href={`/earnings/engagements/${r.engagement.id}/edit`} className="flex items-center gap-3 px-5 py-4 active:bg-soft">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.engagement.color }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.engagement.name}</span>
                    <span className="block text-xs text-mute">
                      {kindLabel(r.engagement.kind)}
                      {r.engagement.kind !== "salary" && ` · ${r.done}/${r.sessions} done`}
                      {r.toLog > 0 && ` · ${r.toLog} to log`}
                      {paid.received.has(r.engagement.id) && ` · ${formatMoney(paid.received.get(r.engagement.id)!, r.engagement.currency)} received`}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold">{formatMoney(r.earned, r.engagement.currency)}</span>
                    {r.projected !== r.earned && (
                      <span className="block text-xs text-mute">of ~{formatMoney(r.projected, r.engagement.currency)}</span>
                    )}
                  </span>
                </Link>
                {/* Only once something is logged (or salary earned) */}
                {r.earned > 0 && (
                  <div className="px-5 pb-4">
                    {paid.due.get(r.engagement.id)
                      ? <ReceivedPaymentButton month={ym} engagementId={r.engagement.id} engagements={payers} />
                      : <p className="text-sm font-semibold">✓ Paid in full</p>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link href="/earnings/calendar" className="btn btn-primary"><CalendarIcon size={20} /> Calendar</Link>
        <Link href="/earnings/engagements" className="btn btn-outline"><ListIcon size={20} /> Engagements</Link>
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-sun-soft px-6 py-12 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-ink text-sun">
        <WalletIcon size={40} />
      </span>
      <h2 className="mt-5 text-xl font-bold">Plan your work, see your earnings</h2>
      <p className="mt-1.5 max-w-xs text-mute">
        Add your chambers, hourly duties, salaried job and OT. They fill your calendar, and every session you log adds up here.
      </p>
      <Link href="/earnings/engagements/new" className="btn btn-primary mt-6 w-full max-w-xs">
        Add your first engagement
      </Link>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <Bar className="mx-auto h-8 w-40" />
      <Bar className="h-40 w-full rounded-3xl" />
      <Bar className="h-24 w-full rounded-3xl" />
      <Bar className="h-48 w-full rounded-3xl" />
    </div>
  );
}
