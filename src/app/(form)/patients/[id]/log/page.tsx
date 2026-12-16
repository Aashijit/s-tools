import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { RecordForm } from "@/components/patients/RecordForm";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { getPad, getPatient, lastPrescription, medicineSuggestions } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Log patient record" };

/** Step 2: photo or written prescription. ?type=photo|prescription skips the question. */
export default function LogForPatientPage({ params, searchParams }: PageProps<"/patients/[id]/log">) {
  return (
    <Suspense fallback={<><PageHeader title="Log patient record" /><FormSkeleton /></>}>
      <LogForm params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LogForm({ params, searchParams }: Pick<PageProps<"/patients/[id]/log">, "params" | "searchParams">) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [patient, last, suggestions, pad] = await Promise.all([
    getPatient(user.id, id), lastPrescription(user.id, id), medicineSuggestions(user.id), getPad(user.id),
  ]);
  if (!patient) notFound();
  const type = sp.type === "photo" || sp.type === "prescription" ? sp.type : null;

  return (
    <>
      <PageHeader title={type === "prescription" ? "Write prescription" : type === "photo" ? "Add photo" : "Log patient record"}
        back={type ? `/patients/${id}` : "/patients/log"} />
      <RecordForm
        patient={{ id: patient.id, name: patient.name, summary: patientSummary(patient, todayISO()) }}
        initialKind={type}
        suggestions={suggestions}
        last={last}
        padReady={!!pad}
      />
    </>
  );
}
