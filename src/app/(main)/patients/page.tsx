import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { ListSkeleton } from "@/components/Skeleton";
import { ChevronRight, PatientsIcon, PlusIcon } from "@/components/icons";
import { SearchBar, SearchBarFallback } from "@/components/documents/SearchBar";
import { requireUser } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { listPatients, type PatientListItem } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Patients" };

const PAGE_SIZE = 30;

export default function PatientsPage({ searchParams }: PageProps<"/patients">) {
  return (
    <>
      <PageHeader
        title="Patients"
        action={
          <Link href="/patients/log" className="btn btn-sun min-h-11 px-4 text-sm">
            <PlusIcon size={18} strokeWidth={2.5} /> Log record
          </Link>
        }
      />
      <div className="space-y-3">
        <Suspense fallback={<SearchBarFallback placeholder="Search name or phone…" />}>
          <SearchBar placeholder="Search name or phone…" label="Search patients" />
        </Suspense>
        <Suspense fallback={<ListSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/patients">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Math.min(50, Number(sp.page) || 1));
  const { items, total } = await listPatients(user.id, q, PAGE_SIZE * page);

  if (!q && total === 0) return <Empty />;

  const next = new URLSearchParams({ ...(q ? { q } : {}), page: String(page + 1) });
  return (
    <>
      <p className="pt-1 text-sm text-mute" aria-live="polite">
        {total} {total === 1 ? "patient" : "patients"}{q ? " found" : ""}
      </p>
      {items.length === 0 ? (
        <div className="rounded-3xl bg-soft px-6 py-10 text-center">
          <p className="text-lg font-semibold">No patient matches “{q}”</p>
          <Link href="/patients/log" className="btn btn-primary mt-5">Add a new patient</Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((p) => <li key={p.id}><PatientRow p={p} /></li>)}
        </ul>
      )}
      {items.length < total && (
        <Link href={`/patients?${next}`} scroll={false} className="btn btn-outline w-full">Show more</Link>
      )}
    </>
  );
}

function PatientRow({ p }: { p: PatientListItem }) {
  const summary = patientSummary(p, todayISO());
  return (
    <Link href={`/patients/${p.id}`} className="card flex items-center gap-3 p-3 active:scale-[0.99] active:bg-soft">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-bold text-sun">
        {p.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{p.name}</span>
        {summary && <span className="block truncate text-sm text-mute">{summary}</span>}
        <span className="block text-xs text-mute">
          {p.record_count === 0 ? "No records yet" : `${p.record_count} ${p.record_count === 1 ? "record" : "records"} · last ${formatDate(p.last_visit)}`}
        </span>
      </span>
      <ChevronRight className="text-mute" />
    </Link>
  );
}

function Empty() {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-sun-soft px-6 py-12 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-ink text-sun">
        <PatientsIcon size={40} />
      </span>
      <h2 className="mt-5 text-xl font-bold">No patients yet</h2>
      <p className="mt-1.5 max-w-xs text-mute">
        Add a patient, then snap their prescription or write one here and share it as a PDF.
      </p>
      <Link href="/patients/log" className="btn btn-primary mt-6 w-full max-w-xs">Log your first patient record</Link>
    </div>
  );
}
