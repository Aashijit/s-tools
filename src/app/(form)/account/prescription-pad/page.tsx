import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { PadForm } from "@/components/patients/PadForm";
import { requireUser } from "@/lib/auth";
import { getPad } from "@/lib/patients";

export const metadata: Metadata = { title: "Prescription pad" };

export default function PadPage({ searchParams }: PageProps<"/account/prescription-pad">) {
  return (
    <Suspense fallback={<><PageHeader title="Prescription pad" /><FormSkeleton /></>}>
      <Pad searchParams={searchParams} />
    </Suspense>
  );
}

async function Pad({ searchParams }: { searchParams: PageProps<"/account/prescription-pad">["searchParams"] }) {
  const user = await requireUser();
  const [pad, sp] = await Promise.all([getPad(user.id), searchParams]);
  // Only go back to a page inside Patients (never an outside URL).
  const back = typeof sp.from === "string" && /^\/patients\/[\w/-]+$/.test(sp.from) ? sp.from : "/account";
  return (
    <>
      <PageHeader title="Prescription pad" back={back} />
      <PadForm initial={pad} defaultName={user.name} back={back} />
    </>
  );
}
