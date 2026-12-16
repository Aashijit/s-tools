import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { EngagementForm } from "@/components/earnings/EngagementForm";
import { requireUser } from "@/lib/auth";
import { listEngagements } from "@/lib/earnings";
import { todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "New engagement" };

export default function NewEngagementPage() {
  return (
    <>
      <PageHeader title="New engagement" back="/earnings/engagements" />
      <Suspense fallback={<FormSkeleton />}>
        <NewForm />
      </Suspense>
    </>
  );
}

async function NewForm() {
  const user = await requireUser();
  const engagements = await listEngagements(user.id, { archived: false });
  const parents = engagements.filter((e) => e.kind !== "ot").map((e) => ({ id: e.id, name: e.name }));
  return <EngagementForm parents={parents} today={todayISO()} usedColors={engagements.map((e) => e.color)} />;
}
