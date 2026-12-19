import Link from "next/link";
import type { DocumentListItem } from "@/lib/documents";
import { categoryLabel } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "./StatusBadge";
import { FileIcon, PdfIcon, StarIcon } from "./icons";

export function Cover({
  fileId, mime, className = "", fileBase = "/api/files",
}: { fileId: string | null; mime: string | null; className?: string; fileBase?: string }) {
  return (
    <div className={`flex items-center justify-center overflow-hidden rounded-2xl bg-soft ${className}`}>
      {fileId && mime?.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${fileBase}/${fileId}?thumb=1`} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : fileId && mime === "application/pdf" ? (
        <PdfIcon size={30} className="text-ink" />
      ) : (
        <FileIcon size={28} className="text-mute" />
      )}
    </div>
  );
}

export function DocumentCard({
  doc, categories = [], href = `/documents/${doc.id}`, fileBase,
}: { doc: DocumentListItem; categories?: { id: string; name: string }[]; href?: string; fileBase?: string }) {
  return (
    <Link
      href={href}
      className="card flex gap-4 p-3 transition active:scale-[0.99] active:bg-soft"
    >
      <Cover fileId={doc.cover_file_id} mime={doc.cover_mime} fileBase={fileBase} className="h-20 w-16 shrink-0" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 truncate text-base font-semibold">{doc.title}</h3>
          {doc.is_favorite && <StarIcon filled size={18} className="mt-0.5 shrink-0 text-sun-deep" />}
        </div>
        <p className="truncate text-sm text-mute">
          {categoryLabel(doc.category, categories)}
          {doc.holder_name && ` · ${doc.holder_name}`}
          {doc.page_count === 0 ? " · No pages" : ` · ${doc.page_count} ${doc.page_count === 1 ? "page" : "pages"}`}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadge doc={doc} />
          {doc.tags.slice(0, 3).map((t) => (
            <span key={t} className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-medium">#{t}</span>
          ))}
          {doc.tags.length > 3 && <span className="text-xs text-mute">+{doc.tags.length - 3}</span>}
        </div>
        <p className="mt-1 text-xs text-mute">Uploaded {formatDate(doc.created_at)}</p>
      </div>
    </Link>
  );
}
