import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { SunflowerMark } from "@/components/Logo";
import { ChevronRight } from "@/components/icons";
import { PageHeader } from "@/components/PageHeader";
import { Bar } from "@/components/Skeleton";
import { APP_SECTION, APP_VERSION } from "@/lib/app-info";
import { requireUser } from "@/lib/auth";
import { documentStats, listCategories, listMembers } from "@/lib/documents";
import { CustomCategories, FamilyMembers } from "@/components/documents/ManageLists";
import { logout } from "../../(auth)/actions";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <>
      <PageHeader title="Account" />
      <Suspense fallback={<Bar className="h-48 w-full rounded-3xl" />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const user = await requireUser();
  const [stats, members, categories] = await Promise.all([
    documentStats(user.id), listMembers(user.id), listCategories(user.id),
  ]);
  return (
    <div className="space-y-6">
      <div className="card flex items-center gap-4 p-5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-xl font-bold text-sun">
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{user.name}</p>
          <p className="truncate text-sm text-mute">{user.email}</p>
        </div>
      </div>

      {user.is_admin && (
        <Link href="/admin" className="flex items-center gap-3 rounded-3xl bg-ink px-5 py-4 text-paper active:opacity-90">
          <span className="flex-1">
            <span className="block font-semibold">Admin dashboard</span>
            <span className="block text-sm text-paper/70">All users and their data, read-only</span>
          </span>
          <ChevronRight />
        </Link>
      )}

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ["Documents", stats.total],
          ["Expiring", stats.expiring],
          ["Expired", stats.expired],
        ].map(([label, n]) => (
          <div key={label} className="rounded-3xl bg-soft px-2 py-4">
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-xs text-mute">{label}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Patients</h2>
        <Link href="/account/prescription-pad" className="card flex items-center gap-3 px-5 py-4 active:bg-soft">
          <span className="flex-1">
            <span className="block font-semibold">Prescription pad</span>
            <span className="block text-sm text-mute">Name, degrees, registration no. and clinic printed on PDFs</span>
          </span>
          <ChevronRight className="text-mute" />
        </Link>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Family members</h2>
        <FamilyMembers members={members} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">Your categories</h2>
        <CustomCategories categories={categories} />
      </section>

      <form action={logout}>
        <button type="submit" className="btn btn-outline w-full">Sign out</button>
      </form>

      <div className="pt-6 text-center text-sm text-mute">
        <p className="flex items-center justify-center gap-2">
          <SunflowerMark size={18} /> Sunflower Tools for {APP_SECTION}
        </p>
        <p className="mt-1 text-xs">Version {APP_VERSION}</p>
      </div>
    </div>
  );
}
