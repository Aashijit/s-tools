import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav, Crumbs } from "@/components/admin/AdminBits";
import { PageGallery } from "@/components/documents/PageGallery";
import { PrescriptionBody } from "@/components/patients/PrescriptionBody";
import { Bar } from "@/components/Skeleton";
import { PdfIcon } from "@/components/icons";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { getRecord } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Admin · Patient record" };

export default function AdminRecordPage({ params }: PageProps<"/admin/users/[id]/patients/[patientId]/records/[recordId]">) {
  return (
    <Suspense fallback={<div className="space-y-4 pt-24"><Bar className="h-16 w-full rounded-3xl" /><Bar className="h-40 w-full rounded-3xl" /></div>}>
      <RecordView params={params} />
    </Suspense>
  );
}

async function RecordView({ params }: { params: PageProps<"/admin/users/[id]/patients/[patientId]/records/[recordId]">["params"] }) {
  const admin = await requireAdmin();
  const { id, patientId, recordId } = await params;
  const [owner, record] = await Promise.all([getAdminUser(id), getRecord(id, recordId)]);
  if (!owner || !record || record.patient_id !== patientId) notFound();
  await logAdminView(admin, "view_record", owner.id, record.id);
  const p = record.patient;
  const written = record.kind === "prescription";

  return (
    <>
      <AdminNav current="users" />
      <Crumbs items={[
        { href: "/admin/users", label: "Users" },
        { href: `/admin/users/${owner.id}`, label: owner.name },
        { href: `/admin/users/${owner.id}/patients/${p.id}`, label: p.name },
        { label: formatDate(record.visit_date) },
      ]} />
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-mute">
            {formatDate(record.visit_date)} · {written ? "Written prescription" : "Photo"}
          </p>
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{p.name}</h1>
          <p className="text-mute">{patientSummary(p, todayISO())}</p>
        </div>
        {written ? (
          <>
            <a href={`/api/admin/users/${owner.id}/records/${record.id}/pdf`} target="_blank" rel="noopener" className="btn btn-outline w-full">
              <PdfIcon size={22} /> Open prescription PDF
            </a>
            <PrescriptionBody record={record} />
          </>
        ) : (
          <PageGallery files={record.files} fileBase={`/api/admin/users/${owner.id}/patient-files`} />
        )}
        {record.notes && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-mute">{written ? "Private note" : "Note"}</h2>
            <p className="whitespace-pre-wrap rounded-3xl bg-soft px-5 py-4">{record.notes}</p>
          </section>
        )}
      </div>
    </>
  );
}
