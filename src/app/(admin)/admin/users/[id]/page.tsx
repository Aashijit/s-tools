import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav, Crumbs, SectionTitle, StatTile } from "@/components/admin/AdminBits";
import { AddShift } from "@/components/admin/AddShift";
import { RunningNow } from "@/components/admin/RunningNow";
import { DocumentCard } from "@/components/DocumentCard";
import { ListSkeleton } from "@/components/Skeleton";
import { ChevronRight } from "@/components/icons";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { relationLabel } from "@/lib/constants";
import { listCategories, listMembers, searchDocuments } from "@/lib/documents";
import { listEngagements, plannedAroundNow } from "@/lib/earnings";
import { formatDate, todayISO } from "@/lib/format";
import { listPatients } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Admin · User" };

export default function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<div className="pt-24"><ListSkeleton rows={4} /></div>}>
      <UserView params={params} />
    </Suspense>
  );
}

async function UserView({ params }: { params: PageProps<"/admin/users/[id]">["params"] }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const user = await getAdminUser(id);
  if (!user) notFound();
  const today = todayISO();
  const [docs, patients, members, categories, duty, engagements] = await Promise.all([
    searchDocuments(user.id, { limit: 200 }), listPatients(user.id, "", 200), listMembers(user.id), listCategories(user.id),
    plannedAroundNow(today, user.id),
    listEngagements(user.id, { archived: false }),
  ]);
  await logAdminView(admin, "view_user", user.id);
  const base = `/admin/users/${user.id}`;
  const signIn = [user.has_google && "Google", user.has_password && "Password"].filter(Boolean).join(" + ") || "—";

  return (
    <>
      <AdminNav current="users" />
      <Crumbs items={[{ href: "/admin/users", label: "Users" }, { label: user.name }]} />
      <div className="space-y-8">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ink text-2xl font-bold text-sun">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{user.name}</h1>
            <p className="truncate text-mute">{user.email}</p>
            <p className="text-sm text-mute">
              Joined {formatDate(user.created_at)} · Sign-in: {signIn}
              {user.last_sign_in && ` · Last signed in ${formatDate(user.last_sign_in)}`}
              {user.is_admin && " · Admin"}
            </p>
          </div>
        </div>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Documents" value={user.documents} />
          <StatTile label="Patients" value={user.patients} />
          <StatTile label="Records" value={user.records} />
          <StatTile label="Engagements" value={user.engagements} />
        </section>

        <div className="space-y-3">
          <RunningNow blocks={duty} />
          <AddShift
            userId={user.id}
            userName={user.name}
            engagements={engagements.map((e) => ({ id: e.id, name: e.name, kind: e.kind, start_date: e.start_date, end_date: e.end_date }))}
          />
        </div>

        <Link href={`${base}/earnings`} className="card flex items-center gap-3 px-5 py-4 active:bg-soft">
          <span className="flex-1 font-semibold">Earnings &amp; engagements</span>
          <ChevronRight className="text-mute" />
        </Link>

        <section>
          <SectionTitle>Documents · {docs.total}{docs.total > docs.items.length && ` (showing ${docs.items.length})`}</SectionTitle>
          {docs.items.length === 0 ? (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No documents.</p>
          ) : (
            <ul className="space-y-3">
              {docs.items.map((d) => (
                <li key={d.id}>
                  <DocumentCard doc={d} categories={categories} href={`${base}/documents/${d.id}`} fileBase={`/api/admin/users/${user.id}/files`} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle>Patients · {patients.total}{patients.total > patients.items.length && ` (showing ${patients.items.length})`}</SectionTitle>
          {patients.items.length === 0 ? (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No patients.</p>
          ) : (
            <ul className="card divide-y-2 divide-line">
              {patients.items.map((p) => (
                <li key={p.id}>
                  <Link href={`${base}/patients/${p.id}`} className="flex items-center gap-3 px-5 py-3.5 active:bg-soft">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block truncate text-sm text-mute">
                        {[patientSummary(p, today), `${p.record_count} ${p.record_count === 1 ? "record" : "records"}`, p.last_visit && `last visit ${formatDate(p.last_visit)}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <ChevronRight className="text-mute" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {(members.length > 0 || categories.length > 0) && (
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="card p-5">
              <SectionTitle>Family members</SectionTitle>
              {members.length ? (
                <ul className="space-y-1 text-sm">{members.map((m) => <li key={m.id}>{m.name} <span className="text-mute">· {relationLabel(m.relation)}</span></li>)}</ul>
              ) : <p className="text-sm text-mute">None</p>}
            </div>
            <div className="card p-5">
              <SectionTitle>Own categories</SectionTitle>
              {categories.length ? (
                <ul className="space-y-1 text-sm">{categories.map((c) => <li key={c.id}>{c.name}</li>)}</ul>
              ) : <p className="text-sm text-mute">None</p>}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
