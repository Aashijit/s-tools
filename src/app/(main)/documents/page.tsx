import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentCard } from "@/components/DocumentCard";
import { PageHeader } from "@/components/PageHeader";
import { ListSkeleton, Bar } from "@/components/Skeleton";
import { FileIcon, PlusIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { listCategories, listMembers, listTags, searchDocuments } from "@/lib/documents";
import { FilterBar } from "@/components/documents/FilterBar";
import { SearchBar, SearchBarFallback } from "@/components/documents/SearchBar";

export const metadata: Metadata = { title: "Documents" };

const PAGE_SIZE = 30;

export default function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  return (
    <>
      <PageHeader
        title="Documents"
        action={
          <Link href="/documents/new" className="btn btn-sun min-h-11 px-4 text-sm">
            <PlusIcon size={18} strokeWidth={2.5} /> Add
          </Link>
        }
      />
      <div className="space-y-3">
        <Suspense fallback={<SearchBarFallback />}>
          <SearchBar />
        </Suspense>
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="flex gap-2"><Bar className="h-10 w-28 rounded-full" /><Bar className="h-10 w-24 rounded-full" /><Bar className="h-10 w-32 rounded-full" /></div>
              <ListSkeleton />
            </div>
          }
        >
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/documents">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const page = Math.max(1, Math.min(50, Number(one("page")) || 1));

  const filters = {
    q: one("q"),
    tags: one("tags")?.split(",").filter(Boolean),
    category: one("category"),
    status: one("status"),
    holder: one("holder"),
    favorite: one("fav") === "1",
    uploadedFrom: one("from"),
    uploadedTo: one("to"),
    sort: one("sort"),
  };
  const filtering = Object.values(filters).some((v) => (Array.isArray(v) ? v.length : !!v));

  const [{ items, total }, tags, members, categories] = await Promise.all([
    searchDocuments(user.id, { ...filters, limit: PAGE_SIZE * page }),
    listTags(user.id),
    listMembers(user.id),
    listCategories(user.id),
  ]);

  if (!filtering && total === 0) return <EmptyLibrary />;

  const nextParams = new URLSearchParams(
    Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  );
  nextParams.set("page", String(page + 1));

  return (
    <>
      <FilterBar tags={tags} members={members} categories={categories} />
      <p className="pt-1 text-sm text-mute" aria-live="polite">
        {total} {total === 1 ? "document" : "documents"}
        {filtering ? " found" : ""}
      </p>
      {items.length === 0 ? (
        <div className="rounded-3xl bg-soft px-6 py-10 text-center">
          <p className="text-lg font-semibold">Nothing matches</p>
          <p className="mt-1 text-sm text-mute">Try a different word, or clear some filters.</p>
          <Link href="/documents" className="btn btn-outline mt-5">Clear search</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((d) => (
            <li key={d.id}><DocumentCard doc={d} categories={categories} /></li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <Link href={`/documents?${nextParams}`} scroll={false} className="btn btn-outline w-full">
          Show more
        </Link>
      )}
    </>
  );
}

function EmptyLibrary() {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-sun-soft px-6 py-12 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-ink text-sun">
        <FileIcon size={40} />
      </span>
      <h2 className="mt-5 text-xl font-bold">No documents yet</h2>
      <p className="mt-1.5 max-w-xs text-mute">
        Take photos of your papers or upload PDFs. Add tags and dates so you can find them in seconds.
      </p>
      <Link href="/documents/new" className="btn btn-primary mt-6 w-full max-w-xs">
        Add your first document
      </Link>
    </div>
  );
}
