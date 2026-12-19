import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav, Crumbs, SectionTitle } from "@/components/admin/AdminBits";
import { Cover } from "@/components/DocumentCard";
import { ListSkeleton } from "@/components/Skeleton";
import { AlertIcon, ChevronRight } from "@/components/icons";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { getPatient, listRecords } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Admin · Patient" };

export default function AdminPatientPage({ params }: PageProps<"/admin/users/[id]/patients/[patientId]">) {
  return (
    <Suspense fallback={<div className="pt-24"><ListSkeleton rows={3} /></div>}>
      <PatientView params={params} />
    </Suspense>
  );
}

async function PatientView({ params }: { params: PageProps<"/admin/users/[id]/patients/[patientId]">["params"] }) {
  const admin = await requireAdmin();
  const { id, patientId } = await params;
  const [owner, patient, records] = await Promise.all([getAdminUser(id), getPatient(id, patientId), listRecords(id, patientId)]);
  if (!owner || !patient) notFound();
  await logAdminView(admin, "view_patient", owner.id, patient.id);
  const base = `/admin/users/${owner.id}/patients/${patient.id}`;

  return (
    <>
      <AdminNav current="users" />
      <Crumbs items={[{ href: "/admin/users", label: "Users" }, { href: `/admin/users/${owner.id}`, label: owner.name }, { label: "Patient" }]} />
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{patient.name}</h1>
          <p className="text-mute">{[patientSummary(patient, todayISO(), false), patient.phone].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-mute">Patient of {owner.name} since {formatDate(patient.created_at)}</p>
        </div>
        {patient.notes && (
          <p className="flex gap-3 rounded-3xl bg-sun-soft px-5 py-4">
            <AlertIcon size={20} className="mt-0.5 shrink-0" />
            <span className="whitespace-pre-wrap font-medium">{patient.notes}</span>
          </p>
        )}
        <section>
          <SectionTitle>History · {records.length}</SectionTitle>
          {records.length === 0 ? (
            <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No records.</p>
          ) : (
            <ol className="space-y-2">
              {records.map((r) => {
                const written = r.kind === "prescription";
                const title = written
                  ? r.diagnosis || r.medicines.map((m) => m.name).slice(0, 3).join(", ") || "Prescription"
                  : r.notes?.split("\n")[0] || "Prescription photo";
                return (
                  <li key={r.id}>
                    <Link href={`${base}/records/${r.id}`} className="card flex items-center gap-3 p-3 active:bg-soft">
                      {written ? (
                        <span className="flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-xl font-bold text-sun">Rx</span>
                      ) : (
                        <Cover fileId={r.cover_file_id} mime={r.cover_mime} fileBase={`/api/admin/users/${owner.id}/patient-files`} className="h-16 w-14 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold uppercase tracking-wider text-mute">{formatDate(r.visit_date)} · {written ? "Written" : "Photo"}</span>
                        <span className="block truncate font-semibold">{title}</span>
                        <span className="block truncate text-sm text-mute">
                          {written ? `${r.medicines.length} ${r.medicines.length === 1 ? "medicine" : "medicines"}` : `${r.file_count} ${r.file_count === 1 ? "page" : "pages"}`}
                        </span>
                      </span>
                      <ChevronRight className="text-mute" />
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
