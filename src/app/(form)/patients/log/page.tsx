import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Bar, ListSkeleton } from "@/components/Skeleton";
import { PatientPicker } from "@/components/patients/PatientPicker";
import { requireUser } from "@/lib/auth";
import { listPatients } from "@/lib/patients";

export const metadata: Metadata = { title: "Log patient record" };

/** Step 1: which patient? */
export default function LogPage() {
  return (
    <>
      <PageHeader title="Log patient record" back="/patients" />
      <Suspense fallback={<div className="space-y-4"><Bar className="h-13 w-full" /><Bar className="h-13 w-full" /><ListSkeleton rows={3} /></div>}>
        <Picker />
      </Suspense>
    </>
  );
}

async function Picker() {
  const user = await requireUser();
  const { items, total } = await listPatients(user.id, "", 8);
  return (
    <div className="pb-10">
      <PatientPicker
        total={total}
        recent={items.map((p) => ({
          id: p.id, name: p.name, phone: p.phone, sex: p.sex,
          age_years: p.age_years, age_noted_on: p.age_noted_on, last_visit: p.last_visit,
        }))}
      />
    </div>
  );
}
