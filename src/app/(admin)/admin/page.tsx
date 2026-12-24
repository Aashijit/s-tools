import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav, SectionTitle, StatTile, WeeklyBars } from "@/components/admin/AdminBits";
import { RunningNow } from "@/components/admin/RunningNow";
import { Bar } from "@/components/Skeleton";
import { ChevronRight } from "@/components/icons";
import { dashboardTotals, listUsers, logAdminView, weeklyActivity } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { plannedAroundNow } from "@/lib/earnings";
import { formatBytes, formatDate, todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Admin" };

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<div className="space-y-4 pt-24"><Bar className="h-28 w-full rounded-3xl" /><Bar className="h-56 w-full rounded-3xl" /></div>}>
      <Dashboard />
    </Suspense>
  );
}

const n = (v: number) => v.toLocaleString("en-IN");
const count = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;

async function Dashboard() {
  const admin = await requireAdmin();
  const [t, weeks, recent, duty] = await Promise.all([
    dashboardTotals(), weeklyActivity(12), listUsers("", 5), plannedAroundNow(todayISO()),
  ]);
  await logAdminView(admin, "view_dashboard");

  return (
    <>
      <AdminNav current="dashboard" />
      <div className="space-y-8">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>

        <RunningNow blocks={duty} showPerson />

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile label="Users" value={n(t.users)} sub={`+${n(t.users_7d)} this week · +${n(t.users_30d)} in 30 days`} />
          <StatTile label="Active (30 days)" value={n(t.active_30d)} sub={`${n(t.google_users)} use Google sign-in`} />
          <StatTile label="Documents" value={n(t.documents)} sub={`${count(t.document_files, "page")} · ${formatBytes(t.document_bytes)}`} />
          <StatTile label="Patients" value={n(t.patients)} sub={`${count(t.records, "record")} · ${formatBytes(t.record_bytes)}`} />
          <StatTile label="Prescriptions written" value={n(t.written_records)} sub={count(t.records - t.written_records, "photo record")} />
          <StatTile label="Engagements" value={n(t.engagements)} sub={`${count(t.sessions_done, "session")} logged`} />
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <WeeklyBars title="New users" unit="new users" points={weeks.map((w) => ({ week: w.week, value: w.signups }))} />
          <WeeklyBars title="New documents & patient records" unit="items" points={weeks.map((w) => ({ week: w.week, value: w.items }))} />
        </section>

        <section>
          <div className="flex items-baseline justify-between">
            <SectionTitle>Newest users</SectionTitle>
            <Link href="/admin/users" className="text-sm font-semibold underline underline-offset-4">All users</Link>
          </div>
          {recent.length === 0 ? (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No users yet.</p>
          ) : (
            <ul className="card divide-y-2 divide-line">
              {recent.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 py-3.5 active:bg-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{u.name}</span>
                      <span className="block truncate text-sm text-mute">{u.email}</span>
                    </span>
                    <span className="text-sm text-mute">{formatDate(u.created_at)}</span>
                    <ChevronRight className="text-mute" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
