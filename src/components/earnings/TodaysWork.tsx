"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Bar } from "@/components/Skeleton";
import { LOG_LOOKBACK_DAYS, addDays, occurrenceSpan, stamp, type Now, type Occurrence } from "@/lib/earnings-core";
import { Agenda, type AgendaDay, type AgendaEngagement } from "./Agenda";

const MAX_TO_LOG = 5;

/* The user's clock, not the server's: the server may run in another timezone.
   Ticks every 30 s so a session moves from "Later today" to "On now" to "Not logged yet". */
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

function toNow(minute: number): Now {
  const d = new Date(minute * 60_000);
  const date = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return { date, min: d.getHours() * 60 + d.getMinutes() };
}

function groupByDay(items: Occurrence[]): AgendaDay[] {
  const days = new Map<string, Occurrence[]>();
  for (const o of items) days.set(o.date, [...(days.get(o.date) ?? []), o]);
  return [...days.entries()].map(([date, list]) => ({ date, items: list }));
}

/**
 * The home page's work list, sorted by where each session stands right now:
 * on now, later today, or over and not logged yet. Done and cancelled sessions,
 * sessions on other days still to come, and salaried work (nothing to log) are left out.
 *
 * `occurrences` must cover from LOG_LOOKBACK_DAYS + 1 days back to tomorrow, so the
 * user's "today" is covered whatever the server's timezone.
 */
export function TodaysWork({ engagements, occurrences }: { engagements: AgendaEngagement[]; occurrences: Occurrence[] }) {
  const minute = useSyncExternalStore(subscribe, minuteNow, () => null);

  if (minute === null) {
    return occurrences.length ? <Bar className="h-24 w-full rounded-3xl" /> : null;
  }

  const now = toNow(minute);
  const t = stamp(now.date, now.min);
  const kinds = new Map(engagements.map((e) => [e.id, e.kind]));
  const oldest = stamp(addDays(now.date, -LOG_LOOKBACK_DAYS), 0);

  const onNow: Occurrence[] = [];
  const later: Occurrence[] = [];
  const toLog: Occurrence[] = [];
  for (const o of occurrences) {
    if (o.status !== "planned" || kinds.get(o.engagement_id) === "salary") continue;
    const { start, end } = occurrenceSpan(o);
    if (end <= t) {
      if (end > oldest) toLog.push(o);
    } else if (start <= t) onNow.push(o);
    else if (o.date === now.date) later.push(o);
  }

  if (!onNow.length && !later.length && !toLog.length) return null;

  // Most recent first: what was just worked is the easiest to remember.
  const recent = groupByDay(toLog.slice(-MAX_TO_LOG)).reverse();
  const props = { engagements, today: now.date, now, canAdd: false };

  return (
    <section className="space-y-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-mute">Your work</h2>
        <Link href="/earnings/calendar" className="text-sm font-semibold text-mute underline">Calendar</Link>
      </div>

      {onNow.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
            <span className="h-2 w-2 animate-pulse rounded-full bg-sun-deep" aria-hidden /> On now
          </h3>
          <Agenda {...props} days={[{ date: now.date, items: onNow }]} dayHeaders={false} />
        </div>
      )}

      {later.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-mute">Later today</h3>
          <Agenda {...props} days={[{ date: now.date, items: later }]} dayHeaders={false} />
        </div>
      )}

      {toLog.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold text-mute">Not logged yet · {toLog.length}</h3>
          <p className="mb-3 text-sm text-mute">Tap one to add patients or hours, or mark it cancelled.</p>
          <Agenda {...props} days={recent} />
          {toLog.length > MAX_TO_LOG && (
            <Link href="/earnings" className="btn btn-outline mt-3 w-full">
              See all {toLog.length} in Earnings
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
