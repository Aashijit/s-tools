import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Bar } from "@/components/Skeleton";
import { Agenda } from "@/components/earnings/Agenda";
import { ChevronLeft, ChevronRight, PlusIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { loadCalendar } from "@/lib/earnings";
import {
  WEEKDAYS, addDays, addMonths, formatDay, formatMoney, formatMonth, isISODate, monthEnd, monthOf,
  monthStart, weekStart, type Occurrence,
} from "@/lib/earnings-core";
import { formatDate, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/earnings/calendar">) {
  return (
    <>
      <PageHeader
        title="Calendar"
        back="/earnings"
        action={
          <Link href="/earnings/engagements/new" className="btn btn-sun min-h-11 px-4 text-sm">
            <PlusIcon size={18} strokeWidth={2.5} /> New
          </Link>
        }
      />
      <Suspense fallback={<CalendarSkeleton />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Calendar({ searchParams }: { searchParams: PageProps<"/earnings/calendar">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const view = sp.view === "month" ? "month" : "week";
  const date = isISODate(sp.date) ? sp.date : today;

  // Month view shows the whole grid (Monday before the 1st → Sunday after the last day).
  const ym = monthOf(date);
  const from = view === "week" ? weekStart(date) : weekStart(monthStart(ym));
  const to = view === "week" ? addDays(from, 6) : addDays(weekStart(monthEnd(ym)), 6);

  const { engagements, occurrences } = await loadCalendar(user.id, from, to);
  const byDay = new Map<string, Occurrence[]>();
  for (const o of occurrences) byDay.set(o.date, [...(byDay.get(o.date) ?? []), o]);

  const href = (v: string, d: string) => `/earnings/calendar?view=${v}&date=${d}`;
  const prev = view === "week" ? addDays(from, -7) : monthStart(addMonths(ym, -1));
  const next = view === "week" ? addDays(from, 7) : monthStart(addMonths(ym, 1));
  const title = view === "week"
    ? `${formatDate(from)} – ${formatDate(to)}`
    : formatMonth(ym);

  // Totals for what's on screen (a week, or the month itself).
  const shown = occurrences.filter((o) => view === "week" || monthOf(o.date) === ym);
  const currencies = new Map<string, { earned: number; projected: number }>();
  const currencyOf = new Map(engagements.map((e) => [e.id, e.currency]));
  for (const o of shown) {
    const c = currencyOf.get(o.engagement_id)!;
    const t = currencies.get(c) ?? { earned: 0, projected: 0 };
    t.earned += o.earned;
    t.projected += o.projected;
    currencies.set(c, t);
  }
  const sessions = shown.filter((o) => o.status !== "cancelled").length;

  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        {(["week", "month"] as const).map((v) => (
          <Link key={v} href={href(v, date)} className={`chip flex-1 justify-center ${view === v ? "chip-on" : ""}`}
            aria-current={view === v ? "page" : undefined}>
            {v === "week" ? "Week" : "Month"}
          </Link>
        ))}
      </div>

      <nav className="flex items-center justify-between" aria-label={view === "week" ? "Week" : "Month"}>
        <Link href={href(view, prev)} className="btn btn-ghost btn-icon" aria-label={`Previous ${view}`}><ChevronLeft /></Link>
        <div className="text-center">
          <p className="font-bold">{title}</p>
          {(today < from || today > to) && (
            <Link href={href(view, today)} className="text-sm font-semibold text-mute underline">Today</Link>
          )}
        </div>
        <Link href={href(view, next)} className="btn btn-ghost btn-icon" aria-label={`Next ${view}`}><ChevronRight /></Link>
      </nav>

      {engagements.length === 0 ? (
        <div className="rounded-3xl bg-sun-soft px-6 py-8 text-center">
          <p className="font-semibold">Your calendar is empty</p>
          <p className="mt-1 text-sm text-mute">Add a chamber, duty, salary or OT and its days show up here.</p>
          <Link href="/earnings/engagements/new" className="btn btn-primary mt-5">Add an engagement</Link>
        </div>
      ) : (
        <>
          <p className="text-sm text-mute">
            {sessions} session{sessions === 1 ? "" : "s"}
            {[...currencies].map(([c, t]) => (
              <span key={c}> · earned <strong className="text-ink">{formatMoney(t.earned, c)}</strong> of ~{formatMoney(t.projected, c)}</span>
            ))}
          </p>

          {view === "month" && (
            <MonthGrid ym={ym} from={from} to={to} selected={date} today={today} byDay={byDay}
              colors={new Map(engagements.map((e) => [e.id, e.color]))} />
          )}

          <Agenda
            engagements={engagements}
            today={today}
            days={
              view === "week"
                ? Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ date: d, items: byDay.get(d) ?? [] }))
                : [{ date, items: byDay.get(date) ?? [] }]
            }
          />
        </>
      )}
    </div>
  );
}

function MonthGrid({
  ym, from, to, selected, today, byDay, colors,
}: {
  ym: string; from: string; to: string; selected: string; today: string;
  byDay: Map<string, Occurrence[]>; colors: Map<string, string>;
}) {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);

  return (
    <div className="card p-3">
      <div className="grid grid-cols-7 text-center text-xs font-semibold text-mute">
        {WEEKDAYS.map((w) => <span key={w.value} className="py-1" aria-hidden>{w.short.slice(0, 2)}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const items = (byDay.get(d) ?? []).filter((o) => o.status !== "cancelled");
          const inMonth = monthOf(d) === ym;
          const isSel = d === selected;
          const isToday = d === today;
          const dots = [...new Set(items.map((o) => colors.get(o.engagement_id)!))].slice(0, 3);
          return (
            <Link key={d} href={`/earnings/calendar?view=month&date=${d}`} scroll={false}
              aria-label={`${formatDay(d, { weekday: "long", day: "numeric", month: "long" })}, ${items.length} session${items.length === 1 ? "" : "s"}`}
              aria-current={isSel ? "date" : undefined}
              className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl text-sm font-semibold transition ${
                isSel ? "bg-ink text-paper" : isToday ? "bg-sun text-ink" : inMonth ? "active:bg-soft" : "text-mute/50"
              }`}>
              {Number(d.slice(8))}
              <span className="flex h-1.5 gap-0.5">
                {dots.map((c) => (
                  <span key={c} className={`h-1.5 w-1.5 rounded-full ${isSel ? "ring-1 ring-paper" : ""}`} style={{ background: c }} />
                ))}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="flex gap-2"><Bar className="h-10 flex-1 rounded-full" /><Bar className="h-10 flex-1 rounded-full" /></div>
      <Bar className="mx-auto h-8 w-48" />
      {Array.from({ length: 4 }, (_, i) => <Bar key={i} className="h-20 w-full rounded-3xl" />)}
    </div>
  );
}
