import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/Logo";
import { Bar } from "@/components/Skeleton";
import { TodaysWork } from "@/components/earnings/TodaysWork";
import { ChevronRight, FileIcon, PatientsIcon, SparkIcon, WalletIcon } from "@/components/icons";
import { APP_SECTION } from "@/lib/app-info";
import { requireUser } from "@/lib/auth";
import { documentStats } from "@/lib/documents";
import { loadCalendar } from "@/lib/earnings";
import { patientStats } from "@/lib/patients";
import { LOG_LOOKBACK_DAYS, addDays, formatMoney, monthEnd, monthOf, monthStart, summarizeMonth } from "@/lib/earnings-core";
import { todayISO } from "@/lib/format";

export default function HomePage() {
  return (
    <>
      <header className="flex min-h-16 items-center pt-[env(safe-area-inset-top)]">
        <Wordmark section={APP_SECTION} />
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <Home />
      </Suspense>
    </>
  );
}

async function Home() {
  const user = await requireUser();
  const today = todayISO();
  const ym = monthOf(today);
  // One day of slack each side: the browser decides what "today" is, and the
  // server's timezone may differ from the user's.
  const from = addDays(today, -(LOG_LOOKBACK_DAYS + 1));
  const to = addDays(today, 1);
  const [stats, cal, patients] = await Promise.all([
    documentStats(user.id),
    loadCalendar(user.id, from < monthStart(ym) ? from : monthStart(ym), to > monthEnd(ym) ? to : monthEnd(ym)),
    patientStats(user.id),
  ]);
  const earnings = summarizeMonth(cal.engagements, cal.occurrences, ym, today).totals;
  const work = cal.occurrences.filter((o) => o.date >= from && o.date <= to && o.status === "planned");
  // "Dr Asha Rao" → "Asha": skip a leading title.
  const words = user.name.trim().split(/\s+/);
  const firstName = (/^(dr|prof|mr|mrs|ms|mx)\.?$/i.test(words[0]) && words[1]) || words[0];
  const attention = stats.expiring + stats.expired;

  return (
    <div className="space-y-6 pt-4">
      <div>
        <p className="text-mute">Hello,</p>
        <h1 className="text-3xl font-bold tracking-tight">{firstName}</h1>
      </div>

      {attention > 0 && (
        <Link
          href="/documents?status=expiring"
          className="flex items-center gap-3 rounded-3xl bg-sun px-5 py-4 font-semibold text-ink active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-sm text-sun">{attention}</span>
          <span className="flex-1">
            {stats.expiring > 0 && `${stats.expiring} expiring soon`}
            {stats.expiring > 0 && stats.expired > 0 && " · "}
            {stats.expired > 0 && `${stats.expired} expired`}
          </span>
          <ChevronRight />
        </Link>
      )}

      <TodaysWork engagements={cal.engagements} occurrences={work} />

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Your tools</h2>
        <div className="grid gap-3">
          <Link href="/patients" className="card group flex items-center gap-4 p-5 active:scale-[0.99] active:bg-soft">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-sun">
              <PatientsIcon size={28} />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold">Patients</span>
              <span className="block text-sm text-mute">
                {patients.patients === 0
                  ? "Patient history and prescriptions"
                  : `${patients.patients} patient${patients.patients === 1 ? "" : "s"}${patients.today ? ` · ${patients.today} logged today` : ""}`}
              </span>
            </span>
            <ChevronRight className="text-mute" />
          </Link>

          <Link href="/documents" className="card group flex items-center gap-4 p-5 active:scale-[0.99] active:bg-soft">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-sun">
              <FileIcon size={28} />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold">Documents</span>
              <span className="block text-sm text-mute">
                {stats.total === 0
                  ? "Scan and store your papers"
                  : `${stats.total} document${stats.total === 1 ? "" : "s"}${stats.favorites ? ` · ${stats.favorites} starred` : ""}`}
              </span>
            </span>
            <ChevronRight className="text-mute" />
          </Link>

          <Link href="/earnings" className="card group flex items-center gap-4 p-5 active:scale-[0.99] active:bg-soft">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-sun">
              <WalletIcon size={28} />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold">Earnings</span>
              <span className="block text-sm text-mute">
                {cal.engagements.length === 0
                  ? "Plan chambers, duties and OT"
                  : earnings.length
                    ? `${earnings.map((t) => formatMoney(t.earned, t.currency)).join(" + ")} earned this month`
                    : "Nothing planned this month"}
              </span>
            </span>
            <ChevronRight className="text-mute" />
          </Link>

          <div className="flex items-center gap-4 rounded-3xl border-2 border-dashed border-line p-5 text-mute">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-soft">
              <SparkIcon size={26} />
            </span>
            <span className="flex-1">
              <span className="block text-lg font-bold">More tools</span>
              <span className="block text-sm">Coming soon</span>
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-3">
        <Link href="/patients/log" className="btn btn-sun w-full text-lg">
          + Log patient record
        </Link>
        <Link href="/documents/new" className="btn btn-outline w-full">
          + Add a document
        </Link>
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-6 pt-4">
      <Bar className="h-12 w-40" />
      <Bar className="h-24 w-full rounded-3xl" />
      <Bar className="h-24 w-full rounded-3xl" />
    </div>
  );
}
