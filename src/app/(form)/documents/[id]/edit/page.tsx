import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { getDocument, listHolders, listTags } from "@/lib/documents";
import { DocumentForm } from "@/components/documents/DocumentForm";
import { FormSkeleton } from "@/components/documents/FormSkeleton";

export const metadata: Metadata = { title: "Edit document" };

export default function EditDocumentPage({ params }: PageProps<"/documents/[id]/edit">) {
  return (
    <Suspense fallback={<><PageHeader title="Edit" /><FormSkeleton /></>}>
      <EditForm params={params} />
    </Suspense>
  );
}

async function EditForm({ params }: { params: PageProps<"/documents/[id]/edit">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const [doc, tags, holders] = await Promise.all([getDocument(user.id, id), listTags(user.id), listHolders(user.id)]);
  if (!doc) notFound();

  return (
    <>
      <PageHeader title="Edit" back={`/documents/${doc.id}`} />
      <DocumentForm
        initial={{
          id: doc.id, title: doc.title, category: doc.category, holder: doc.holder, issuer: doc.issuer,
          doc_number: doc.doc_number, issue_date: doc.issue_date, valid_from: doc.valid_from,
          expiry_date: doc.expiry_date, remind_days: doc.remind_days, amount: doc.amount,
          currency: doc.currency, location: doc.location, notes: doc.notes,
          is_favorite: doc.is_favorite, tags: doc.tags,
          files: doc.files.map((f) => ({
            id: f.id, mime_type: f.mime_type, original_name: f.original_name,
            size_bytes: f.size_bytes, has_thumb: f.has_thumb,
          })),
        }}
        tagSuggestions={tags.map((t) => t.name)}
        holderSuggestions={holders}
      />
    </>
  );
}
