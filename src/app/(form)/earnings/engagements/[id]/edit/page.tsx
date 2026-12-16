import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { FormSkeleton } from "@/components/documents/FormSkeleton";
import { EngagementForm } from "@/components/earnings/EngagementForm";
import { requireUser } from "@/lib/auth";
import { getEngagement, listEngagements, upcomingShifts } from "@/lib/earnings";
import { todayISO } from "@/lib/format";

export const metadata: Metadata = { title: "Edit engagement" };

export default function EditEngagementPage({ params }: PageProps<"/earnings/engagements/[id]/edit">) {
  return (
    <Suspense fallback={<><PageHeader title="Edit" /><FormSkeleton /></>}>
      <EditForm params={params} />
    </Suspense>
  );
}

async function EditForm({ params }: { params: PageProps<"/earnings/engagements/[id]/edit">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const today = todayISO();
  const [engagement, all, shifts] = await Promise.all([
    getEngagement(user.id, id),
    listEngagements(user.id, { archived: false }),
    upcomingShifts(user.id, id, today),
  ]);
  if (!engagement) notFound();

  const parents = all.filter((e) => e.kind !== "ot" && e.id !== id).map((e) => ({ id: e.id, name: e.name }));
  return (
    <>
      <PageHeader title={engagement.name} back="/earnings/engagements" />
      <EngagementForm initial={engagement} shifts={shifts} parents={parents} today={today} />
    </>
  );
}
