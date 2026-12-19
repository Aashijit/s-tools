import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminBits";
import { ListSkeleton } from "@/components/Skeleton";
import { ChevronRight } from "@/components/icons";
import { listUsers, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Admin · Users" };

export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<div className="pt-24"><ListSkeleton rows={5} /></div>}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

async function Users({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const users = await listUsers(q, 500);
  await logAdminView(admin, "view_users");

  return (
    <>
      <AdminNav current="users" />
      <div className="space-y-5">
        <h1 className="text-2xl font-bold tracking-tight">Users <span className="font-normal text-mute">· {users.length}{users.length === 500 ? "+" : ""}</span></h1>
        <form className="flex gap-2" role="search">
          <input name="q" defaultValue={q} placeholder="Search name or email" className="input flex-1" aria-label="Search users" />
          <button className="btn btn-primary px-5">Search</button>
        </form>
        {users.length === 0 ? (
          <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">{q ? "No users match." : "No users yet."}</p>
        ) : (
          <ul className="card divide-y-2 divide-line">
            {users.map((u) => (
              <li key={u.id}>
                <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 py-3.5 active:bg-soft">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold">{u.name}</span>
                      {u.is_admin && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase text-sun">Admin</span>}
                    </span>
                    <span className="block truncate text-sm text-mute">{u.email}</span>
                    <span className="block text-xs text-mute">
                      {u.documents} docs · {u.patients} patients · {u.records} records · {u.engagements} engagements
                    </span>
                  </span>
                  <span className="hidden text-right text-xs text-mute sm:block">
                    Joined {formatDate(u.created_at)}<br />
                    {u.last_sign_in ? `Signed in ${formatDate(u.last_sign_in)}` : "No active session"}
                  </span>
                  <ChevronRight className="text-mute" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
