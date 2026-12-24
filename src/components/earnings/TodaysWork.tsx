"use client";

import Link from "next/link";
import { useState } from "react";
import { Bar } from "@/components/Skeleton";
import { LOG_LOOKBACK_DAYS, addDays, isRunning, occurrenceSpan, stamp, type Occurrence } from "@/lib/earnings-core";
import { Agenda, SessionSheet, type AgendaDay, type AgendaEngagement } from "./Agenda";
import { RunningCard } from "./RunningCard";
import { useNow } from "./useNow";

const MAX_TO_LOG = 5;

function groupByDay(items: Occurrence[]): AgendaDay[] {
  const days = new Map<string, Occurrence[]>();
  for (const o of items) days.set(o.date, [...(days.get(o.date) ?? []), o]);
  return [...days.entries()].map(([date, list]) => ({ date, items: list }));
}

/**
 * The home page's work list, sorted by where each session stands right now:
 * running now, later today, or over and not logged yet. Done and cancelled sessions and
 * sessions on other days still to come are left out. Salaried work shows only while it
 * runs: there is nothing to log for it.
 *
 * `occurrences` must cover from LOG_LOOKBACK_DAYS + 1 days back to tomorrow, so the
 * user's "today" is covered whatever the server's timezone.
 */
export function TodaysWork({ engagements, occurrences }: { engagements: AgendaEngagement[]; occurrences: Occurrence[] }) {
  const now = useNow();
  const [open, setOpen] = useState<Occurrence | null>(null);

  if (!now) {
    return occurrences.length ? <Bar className="h-24 w-full rounded-3xl" /> : null;
  }

  const t = stamp(now.date, now.min);
  const byId = new Map(engagements.map((e) => [e.id, e]));
  const oldest = stamp(addDays(now.date, -LOG_LOOKBACK_DAYS), 0);

  const running: Occurrence[] = [];
  const later: Occurrence[] = [];
  const toLog: Occurrence[] = [];
  for (const o of occurrences) {
    const e = byId.get(o.engagement_id);
    if (!e || o.status !== "planned") continue;
    if (isRunning(o, now)) {
      if (!e.archived) running.push(o);
      continue;
    }
    if (e.kind === "salary") continue;
    const { start, end } = occurrenceSpan(o);
    if (end <= t) {
      if (end > oldest) toLog.push(o);
    } else if (start > t && o.date === now.date) later.push(o);
  }

  if (!running.length && !later.length && !toLog.length) return null;

  // Most recent first: what was just worked is the easiest to remember.
  const recent = groupByDay(toLog.slice(-MAX_TO_LOG)).reverse();
  const props = { engagements, today: now.date, now, canAdd: false };

  return (
    <section className="space-y-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-mute">Your work</h2>
        <Link href="/earnings/calendar" className="text-sm font-semibold text-mute underline">Calendar</Link>
      </div>

      {running.length > 0 && (
        <ul className="space-y-3">
          {running.map((o) => {
            const e = byId.get(o.engagement_id)!;
            return (
              <li key={o.key}>
                <button type="button" onClick={() => setOpen(o)} className="block w-full active:scale-[0.99]">
                  <RunningCard name={e.name} color={e.color} kind={e.kind} o={o} now={now} overlaps={o.overlaps} />
                </button>
              </li>
            );
          })}
        </ul>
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

      {open && byId.get(open.engagement_id) && (
        <SessionSheet o={open} e={byId.get(open.engagement_id)!} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}
