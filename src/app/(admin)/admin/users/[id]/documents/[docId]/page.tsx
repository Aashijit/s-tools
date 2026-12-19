import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav, Crumbs } from "@/components/admin/AdminBits";
import { PageGallery } from "@/components/documents/PageGallery";
import { Bar } from "@/components/Skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { categoryLabel, relationLabel } from "@/lib/constants";
import { getDocument, listCategories } from "@/lib/documents";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Admin · Document" };

export default function AdminDocumentPage({ params }: PageProps<"/admin/users/[id]/documents/[docId]">) {
  return (
    <Suspense fallback={<div className="space-y-4 pt-24"><Bar className="aspect-[4/3] w-full rounded-3xl" /><Bar className="h-40 w-full rounded-3xl" /></div>}>
      <DocumentView params={params} />
    </Suspense>
  );
}

async function DocumentView({ params }: { params: PageProps<"/admin/users/[id]/documents/[docId]">["params"] }) {
  const admin = await requireAdmin();
  const { id, docId } = await params;
  const [owner, doc, categories] = await Promise.all([getAdminUser(id), getDocument(id, docId), listCategories(id)]);
  if (!owner || !doc) notFound();
  await logAdminView(admin, "view_document", owner.id, doc.id);

  const rows: [string, string | null][] = [
    ["Category", categoryLabel(doc.category, categories)],
    ["Belongs to", doc.holder_name ? `${doc.holder_name} (${relationLabel(doc.holder_relation ?? "other")})` : owner.name],
    ...doc.fields.map((f) => [f.label, f.value] as [string, string]),
    ["Issue date", doc.issue_date && formatDate(doc.issue_date)],
    ["Valid from", doc.valid_from && formatDate(doc.valid_from)],
    ["Expires on", doc.expiry_date ? formatDate(doc.expiry_date) : "Never"],
    ["Reminder", doc.expiry_date ? `${doc.remind_days} days before` : null],
    ["Favourite", doc.is_favorite ? "Yes" : null],
    ["Uploaded", formatDate(doc.created_at)],
    ["Last changed", formatDate(doc.updated_at)],
  ];

  return (
    <>
      <AdminNav current="users" />
      <Crumbs items={[{ href: "/admin/users", label: "Users" }, { href: `/admin/users/${owner.id}`, label: owner.name }, { label: "Document" }]} />
      <div className="space-y-6">
        <PageGallery files={doc.files} fileBase={`/api/admin/users/${owner.id}/files`} />
        <div>
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{doc.title}</h1>
          <div className="mt-3"><StatusBadge doc={doc} large /></div>
        </div>
        {doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">{doc.tags.map((t) => <span key={t} className="chip">#{t}</span>)}</div>
        )}
        <dl className="card divide-y-2 divide-line">
          {rows.filter(([, v]) => v).map(([k, v], i) => (
            <div key={`${k}-${i}`} className="flex justify-between gap-4 px-5 py-3.5">
              <dt className="text-sm text-mute">{k}</dt>
              <dd className="text-right text-sm font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {doc.notes && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-mute">Notes</h2>
            <p className="whitespace-pre-wrap rounded-3xl bg-soft px-5 py-4">{doc.notes}</p>
          </section>
        )}
      </div>
    </>
  );
}
