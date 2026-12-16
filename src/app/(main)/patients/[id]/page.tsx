import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cover } from "@/components/DocumentCard";
import { PageHeader } from "@/components/PageHeader";
import { Bar, ListSkeleton } from "@/components/Skeleton";
import { AlertIcon, CameraIcon, ChevronRight, EditIcon, PenIcon, PhoneIcon } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { getPatient, listRecords, type RecordListItem } from "@/lib/patients";
import { patientSummary } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Patient" };

export default function PatientPage({ params }: PageProps<"/patients/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="" back="/patients" />
          <div className="space-y-4"><Bar className="h-24 w-full rounded-3xl" /><Bar className="h-14 w-full" /><ListSkeleton rows={3} /></div>
        </>
      }
    >
      <PatientView params={params} />
    </Suspense>
  );
}

async function PatientView({ params }: { params: PageProps<"/patients/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const [patient, records] = await Promise.all([getPatient(user.id, id), listRecords(user.id, id)]);
  if (!patient) notFound();
  const today = todayISO();
  const summary = patientSummary(patient, today, false);
  const followUp = records
    .map((r) => r.follow_up)
    .filter((d): d is string => !!d && d >= today)
    .sort()[0];

  return (
    <>
      <PageHeader
        title=""
        back="/patients"
        action={
          <Link href={`/patients/${patient.id}/edit`} className="btn btn-ghost min-h-11 px-4 text-sm">
            <EditIcon size={18} /> Edit
          </Link>
        }
      />
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ink text-2xl font-bold text-sun">
            {patient.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold leading-tight tracking-tight">{patient.name}</h1>
            {summary && <p className="text-mute">{summary}</p>}
          </div>
          {patient.phone && (
            <a href={`tel:${patient.phone.replace(/[^\d+]/g, "")}`} className="btn btn-ghost btn-icon" aria-label={`Call ${patient.phone}`}>
              <PhoneIcon size={20} />
            </a>
          )}
        </div>

        {patient.notes && (
          <p className="flex gap-3 rounded-3xl bg-sun-soft px-5 py-4">
            <AlertIcon size={20} className="mt-0.5 shrink-0" />
            <span className="whitespace-pre-wrap font-medium">{patient.notes}</span>
          </p>
        )}

        {followUp && (
          <p className="rounded-3xl border-2 border-ink px-5 py-3 font-semibold">
            Follow-up {followUp === today ? "today" : `on ${formatDate(followUp)}`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Link href={`/patients/${patient.id}/log?type=photo`} className="btn btn-sun flex-col gap-1 py-4">
            <CameraIcon size={26} /> Add photo
          </Link>
          <Link href={`/patients/${patient.id}/log?type=prescription`} className="btn btn-primary flex-col gap-1 py-4">
            <PenIcon size={24} /> Write prescription
          </Link>
        </div>

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">
            History {records.length > 0 && `· ${records.length}`}
          </h2>
          {records.length === 0 ? (
            <p className="rounded-3xl bg-soft px-6 py-8 text-center text-mute">
              Nothing yet. Add a photo of a prescription or write one above.
            </p>
          ) : (
            <ol className="space-y-2">
              {records.map((r) => <li key={r.id}><RecordRow r={r} patientId={patient.id} /></li>)}
            </ol>
          )}
        </section>

        <p className="text-center text-xs text-mute">Patient since {formatDate(patient.created_at)}</p>
      </div>
    </>
  );
}

function RecordRow({ r, patientId }: { r: RecordListItem; patientId: string }) {
  const written = r.kind === "prescription";
  const title = written
    ? r.diagnosis || r.medicines.map((m) => m.name).slice(0, 3).join(", ") || "Prescription"
    : r.notes?.split("\n")[0] || "Prescription photo";
  const sub = written
    ? `${r.medicines.length} ${r.medicines.length === 1 ? "medicine" : "medicines"}${r.diagnosis && r.medicines.length ? ` · ${r.medicines.map((m) => m.name).slice(0, 2).join(", ")}` : ""}`
    : `${r.file_count} ${r.file_count === 1 ? "page" : "pages"}`;
  return (
    <Link href={`/patients/${patientId}/records/${r.id}`} className="card flex items-center gap-3 p-3 active:scale-[0.99] active:bg-soft">
      {written ? (
        <span className="flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-xl font-bold text-sun">Rx</span>
      ) : (
        <Cover fileId={r.cover_file_id} mime={r.cover_mime} fileBase="/api/patient-files" className="h-16 w-14 shrink-0" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wider text-mute">
          {formatDate(r.visit_date)} · {written ? "Written" : "Photo"}
        </span>
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-sm text-mute">{sub}</span>
      </span>
      <ChevronRight className="text-mute" />
    </Link>
  );
}
