import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminBits";
import { ListSkeleton } from "@/components/Skeleton";
import { listAudit, logAdminView, type AdminAction } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin · Audit log" };

const LABELS: Record<AdminAction, string> = {
  view_dashboard: "Viewed the dashboard",
  view_users: "Viewed the user list",
  view_user: "Viewed user",
  view_document: "Viewed a document of",
  view_patient: "Viewed a patient of",
  view_record: "Viewed a patient record of",
  view_earnings: "Viewed earnings of",
  open_file: "Opened a document page of",
  open_record_file: "Opened a record page of",
  open_prescription_pdf: "Opened a prescription PDF of",
  view_audit: "Viewed the audit log",
  add_shift: "Added a shift for",
};

const stamp = (d: string) =>
  new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function AdminAuditPage() {
  return (
    <Suspense fallback={<div className="pt-24"><ListSkeleton rows={5} /></div>}>
      <Audit />
    </Suspense>
  );
}

async function Audit() {
  const admin = await requireAdmin();
  await logAdminView(admin, "view_audit");
  const entries = await listAudit(300);

  return (
    <>
      <AdminNav current="audit" />
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Audit log</h1>
          <p className="text-sm text-mute">The latest 300 admin views and changes. Times are IST.</p>
        </div>
        <ol className="card divide-y-2 divide-line">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-3 text-sm">
              <time className="w-36 shrink-0 tabular-nums text-mute" dateTime={new Date(e.created_at).toISOString()}>{stamp(e.created_at)}</time>
              <span className="min-w-0 flex-1">
                <b>{e.admin_name ?? "Deleted admin"}</b> {LABELS[e.action] ?? e.action}
                {e.target_user_id && (
                  <> {e.target_user_name ? <Link href={`/admin/users/${e.target_user_id}`} className="font-semibold underline underline-offset-4">{e.target_user_name}</Link> : "a deleted user"}</>
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
