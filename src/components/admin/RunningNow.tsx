"use client";

import Link from "next/link";
import { RunningCard } from "@/components/earnings/RunningCard";
import { useNow } from "@/components/earnings/useNow";
import { Bar } from "@/components/Skeleton";
import { isRunning } from "@/lib/earnings-core";
import type { DutyBlock } from "@/lib/earnings";

/** Engagements in progress by the viewer's clock. `blocks` come from plannedAroundNow. */
export function RunningNow({ blocks, showPerson = false }: { blocks: DutyBlock[]; showPerson?: boolean }) {
  const now = useNow();
  const running = now ? blocks.filter((b) => isRunning(b, now)) : [];
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">
        Running now{running.length > 0 && ` · ${running.length}`}
      </h2>
      {!now ? (
        <Bar className="h-14 w-full rounded-2xl" />
      ) : running.length === 0 ? (
        <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No engagement is running right now.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {running.map((b) => (
            <li key={b.key} className="min-w-0">
              <Link href={`/admin/users/${b.user_id}${showPerson ? "" : "/earnings"}`} className="block active:scale-[0.99]">
                <RunningCard name={b.name} person={showPerson ? b.user_name : undefined} color={b.color} kind={b.kind} o={b} now={now} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
