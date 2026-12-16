import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { categoryOptions } from "@/lib/constants";
import { listCategories, listMembers, listTags } from "@/lib/documents";
import { DocumentForm } from "@/components/documents/DocumentForm";
import { FormSkeleton } from "@/components/documents/FormSkeleton";

export const metadata: Metadata = { title: "Add document" };

export default function NewDocumentPage() {
  return (
    <>
      <PageHeader title="Add document" back="/documents" />
      <Suspense fallback={<FormSkeleton />}>
        <NewForm />
      </Suspense>
    </>
  );
}

async function NewForm() {
  const user = await requireUser();
  const [tags, categories, members] = await Promise.all([listTags(user.id), listCategories(user.id), listMembers(user.id)]);
  return (
    <DocumentForm tagSuggestions={tags.map((t) => t.name)} categories={categoryOptions(categories)} members={members} />
  );
}
