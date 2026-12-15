import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Bar } from "@/components/Skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { EditIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { categoryLabel } from "@/lib/constants";
import { getDocument } from "@/lib/documents";
import { formatDate } from "@/lib/format";
import { DeleteButton, FavoriteButton } from "@/components/documents/DocumentActions";
import { PageGallery } from "@/components/documents/PageGallery";

export const metadata: Metadata = { title: "Document" };

export default function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="" back="/documents" />
          <div className="space-y-4"><Bar className="aspect-[4/3] w-full rounded-3xl" /><Bar className="h-8 w-2/3" /><Bar className="h-40 w-full rounded-3xl" /></div>
        </>
      }
    >
      <DocumentView params={params} />
    </Suspense>
  );
}

async function DocumentView({ params }: { params: PageProps<"/documents/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const doc = await getDocument(user.id, id);
  if (!doc) notFound();

  const money =
    doc.amount != null
      ? new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(doc.amount) +
        (doc.currency ? ` ${doc.currency}` : "")
      : null;

  const rows: [string, string | null][] = [
    ["Category", categoryLabel(doc.category)],
    ["Belongs to", doc.holder],
    ["Document number", doc.doc_number],
    ["Issued by", doc.issuer],
    ["Issue date", doc.issue_date && formatDate(doc.issue_date)],
    ["Valid from", doc.valid_from && formatDate(doc.valid_from)],
    ["Expires on", doc.expiry_date ? formatDate(doc.expiry_date) : "Never"],
    ["Reminder", doc.expiry_date ? `${doc.remind_days} days before` : null],
    ["Amount", money],
    ["Original kept at", doc.location],
    ["Uploaded", formatDate(doc.created_at)],
    ["Last changed", formatDate(doc.updated_at)],
  ];

  return (
    <>
      <PageHeader
        title=""
        back="/documents"
        action={
          <div className="flex gap-2">
            <FavoriteButton id={doc.id} favorite={doc.is_favorite} />
            <Link href={`/documents/${doc.id}/edit`} className="btn btn-primary min-h-11 px-4 text-sm">
              <EditIcon size={18} /> Edit
            </Link>
          </div>
        }
      />

      <div className="space-y-6">
        <PageGallery files={doc.files} />

        <div>
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{doc.title}</h1>
          <div className="mt-3"><StatusBadge doc={doc} large /></div>
        </div>

        {doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {doc.tags.map((t) => (
              <Link key={t} href={`/documents?tags=${encodeURIComponent(t)}`} className="chip">#{t}</Link>
            ))}
          </div>
        )}

        <dl className="card divide-y-2 divide-line">
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-5 py-3.5">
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

        <DeleteButton id={doc.id} title={doc.title} />
      </div>
    </>
  );
}
