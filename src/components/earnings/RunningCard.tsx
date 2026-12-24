import { AlertIcon } from "@/components/icons";
import { formatDuration, formatTimeRange, kindLabel, occurrenceSpan, stamp, type Kind, type Now, type Occurrence } from "@/lib/earnings-core";

/** An engagement in progress: its hours, how far along it is and the time left. */
export function RunningCard({ name, person, color, kind, o, now, overlaps = [] }: {
  name: string;
  /** Whose engagement it is, in the admin view. */
  person?: string;
  color: string;
  kind: Kind;
  o: Pick<Occurrence, "date" | "start_time" | "end_time">;
  now: Now;
  /** Names of other engagements booked at the same time. */
  overlaps?: string[];
}) {
  const { start, end } = occurrenceSpan(o);
  const t = stamp(now.date, now.min);
  const pct = Math.min(100, Math.max(0, Math.round(((t - start) / (end - start)) * 100)));

  return (
    <span className="block rounded-3xl bg-ink p-5 text-left text-paper">
      <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sun">
        <span className="h-2 w-2 animate-pulse rounded-full bg-sun" aria-hidden /> Running now
      </span>
      {person && <span className="mt-2 block truncate text-sm text-paper/70">{person}</span>}
      <span className={`${person ? "" : "mt-2"} flex items-center gap-2.5`}>
        <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-paper/40" style={{ background: color }} aria-hidden />
        <span className="min-w-0 truncate text-xl font-bold">{name}</span>
      </span>
      <span className="mt-0.5 block text-sm text-paper/70">{kindLabel(kind)} · {formatTimeRange(o.start_time, o.end_time)}</span>
      <span className="mt-4 block h-2 overflow-hidden rounded-full bg-paper/15" aria-hidden>
        <span className="block h-full rounded-full bg-sun" style={{ width: `${pct}%` }} />
      </span>
      <span className="mt-2 flex justify-between gap-3 text-sm text-paper/70">
        <span>{formatDuration(t - start)} in</span>
        <span className="font-semibold text-paper">{formatDuration(end - t)} left</span>
      </span>
      {overlaps.length > 0 && (
        <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-sun">
          <AlertIcon size={14} /> Overlaps {overlaps.join(", ")}
        </span>
      )}
    </span>
  );
}
