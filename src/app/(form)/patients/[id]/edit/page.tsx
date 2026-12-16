import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { EditPatient } from "@/components/patients/PatientForm";
import { DeletePatientButton } from "@/components/patients/RecordActions";
import { requireUser } from "@/lib/auth";
import { currentAge } from "@/lib/patients-core";
import { getPatient } from "@/lib/patients";
import { todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Edit patient" };

export default function EditPatientPage({ params }: PageProps<"/patients/[id]/edit">) {
  return (
    <Suspense fallback={<><PageHeader title="Edit patient" /><FormSkeleton /></>}>
      <EditForm params={params} />
    </Suspense>
  );
}

async function EditForm({ params }: { params: PageProps<"/patients/[id]/edit">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const p = await getPatient(user.id, id);
  if (!p) notFound();
  const age = currentAge(p.age_years, p.age_noted_on, todayISO());

  return (
    <>
      <PageHeader title="Edit patient" back={`/patients/${p.id}`} />
      <div className="space-y-10 pb-10">
        <EditPatient
          id={p.id}
          initial={{ name: p.name, phone: p.phone ?? "", age_years: age == null ? "" : String(age), sex: p.sex ?? "", notes: p.notes ?? "" }}
        />
        <DeletePatientButton id={p.id} name={p.name} />
      </div>
    </>
  );
}
