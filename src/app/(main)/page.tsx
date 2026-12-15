import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/Logo";
import { Bar } from "@/components/Skeleton";
import { ChevronRight, FileIcon, SparkIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { documentStats } from "@/lib/documents";

export default function HomePage() {
  return (
    <>
      <header className="flex min-h-16 items-center pt-[env(safe-area-inset-top)]">
        <Wordmark />
      </header>
      <Suspense fallback={<HomeSkeleton />}>
        <Home />
      </Suspense>
    </>
  );
}

async function Home() {
  const user = await requireUser();
  const stats = await documentStats(user.id);
  const first = user.name.split(" ")[0];
  const attention = stats.expiring + stats.expired;

  return (
    <div className="space-y-6 pt-4">
      <div>
        <p className="text-mute">Hello,</p>
        <h1 className="text-3xl font-bold tracking-tight">{first}</h1>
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

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Your tools</h2>
        <div className="grid gap-3">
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

      <Link href="/documents/new" className="btn btn-sun w-full text-lg">
        + Add a document
      </Link>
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
