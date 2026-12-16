import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { RecordForm } from "@/components/patients/RecordForm";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { getPad, getRecord, medicineSuggestions } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Edit record" };

export default function EditRecordPage({ params }: PageProps<"/patients/[id]/records/[recordId]/edit">) {
  return (
    <Suspense fallback={<><PageHeader title="Edit record" /><FormSkeleton /></>}>
      <EditForm params={params} />
    </Suspense>
  );
}

async function EditForm({ params }: { params: PageProps<"/patients/[id]/records/[recordId]/edit">["params"] }) {
  const user = await requireUser();
  const { id, recordId } = await params;
  const [record, suggestions, pad] = await Promise.all([getRecord(user.id, recordId), medicineSuggestions(user.id), getPad(user.id)]);
  if (!record || record.patient_id !== id) notFound();
  const p = record.patient;

  return (
    <>
      <PageHeader title="Edit record" back={`/patients/${p.id}/records/${record.id}`} />
      <RecordForm
        patient={{ id: p.id, name: p.name, summary: patientSummary(p, todayISO()) }}
        initial={{
          id: record.id,
          kind: record.kind,
          visit_date: record.visit_date,
          complaints: record.complaints,
          diagnosis: record.diagnosis,
          medicines: record.medicines,
          advice: record.advice,
          follow_up: record.follow_up,
          notes: record.notes,
          files: record.files,
        }}
        suggestions={suggestions}
        last={null}
        padReady={!!pad}
      />
    </>
  );
}
