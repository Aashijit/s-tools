import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { ListSkeleton } from "@/components/Skeleton";
import { ChevronRight, PlusIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { listEngagements, nextDates } from "@/lib/earnings";
import { kindLabel, rateSummary, scheduleSummary, type Engagement, type NextDates } from "@/lib/earnings-core";
import { formatDate, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Engagements" };

export default function EngagementsPage() {
  return (
    <>
      <PageHeader
        title="Engagements"
        back="/earnings"
        action={
          <Link href="/earnings/engagements/new" className="btn btn-sun min-h-11 px-4 text-sm">
            <PlusIcon size={18} strokeWidth={2.5} /> New
          </Link>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  const user = await requireUser();
  const today = todayISO();
  const [all, dates] = await Promise.all([listEngagements(user.id), nextDates(user.id, today)]);
  const active = all.filter((e) => !e.archived);
  const archived = all.filter((e) => e.archived);

  if (!all.length) {
    return (
      <div className="rounded-3xl bg-sun-soft px-6 py-10 text-center">
        <p className="text-lg font-semibold">No engagements yet</p>
        <p className="mt-1 text-sm text-mute">A chamber, an hourly duty, a monthly salary or OT.</p>
        <Link href="/earnings/engagements/new" className="btn btn-primary mt-5">Add one</Link>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <ul className="space-y-3">
        {active.map((e) => <li key={e.id}><EngagementCard e={e} dates={dates} today={today} /></li>)}
      </ul>
      {archived.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Archived</h2>
          <ul className="space-y-3 opacity-70">
            {archived.map((e) => <li key={e.id}><EngagementCard e={e} dates={dates} today={today} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function EngagementCard({ e, dates, today }: { e: Engagement; dates: NextDates; today: string }) {
  const ended = e.end_date && e.end_date < today;
  const upcoming = e.start_date > today;
  return (
    <Link href={`/earnings/engagements/${e.id}/edit`} className="card flex items-stretch overflow-hidden active:scale-[0.99] active:bg-soft">
      <span className="w-2 shrink-0" style={{ background: e.color }} aria-hidden />
      <span className="min-w-0 flex-1 px-4 py-4">
        <span className="flex items-center gap-2">
          <span className="truncate text-lg font-bold">{e.name}</span>
          <span className="shrink-0 rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold">{kindLabel(e.kind)}</span>
        </span>
        <span className="mt-0.5 block text-sm font-semibold">{rateSummary(e)}</span>
        {(e.kind !== "salary" || e.slots.length > 0) &&
          scheduleSummary(e, dates, today).map((line) => <span key={line} className="block text-sm text-mute">{line}</span>)}
        {(ended || upcoming || e.end_date) && (
          <span className="mt-1 block text-xs text-mute">
            {upcoming ? `Starts ${formatDate(e.start_date)}` : ended ? `Ended ${formatDate(e.end_date)}` : `Until ${formatDate(e.end_date)}`}
          </span>
        )}
      </span>
      <span className="flex items-center pr-4 text-mute"><ChevronRight /></span>
    </Link>
  );
}
