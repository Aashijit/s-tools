import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Bar } from "@/components/Skeleton";
import { EditIcon } from "@/components/icons";
import { PageGallery } from "@/components/documents/PageGallery";
import { DeleteRecordButton, SharePdf } from "@/components/patients/RecordActions";
import { requireUser } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { getPad, getRecord } from "@/lib/patients";
import { frequencyHint, medicineLine, patientSummary, prescriptionFileName } from "@/lib/patients-core";

export const metadata: Metadata = { title: "Patient record" };

export default function RecordPage({ params }: PageProps<"/patients/[id]/records/[recordId]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="" />
          <div className="space-y-4"><Bar className="h-16 w-full rounded-3xl" /><Bar className="h-40 w-full rounded-3xl" /></div>
        </>
      }
    >
      <RecordView params={params} />
    </Suspense>
  );
}

async function RecordView({ params }: { params: PageProps<"/patients/[id]/records/[recordId]">["params"] }) {
  const user = await requireUser();
  const { id, recordId } = await params;
  const [record, pad] = await Promise.all([getRecord(user.id, recordId), getPad(user.id)]);
  if (!record || record.patient_id !== id) notFound();
  const p = record.patient;
  const written = record.kind === "prescription";
  const here = `/patients/${p.id}/records/${record.id}`;

  return (
    <>
      <PageHeader
        title=""
        back={`/patients/${p.id}`}
        action={
          <Link href={`${here}/edit`} className="btn btn-ghost min-h-11 px-4 text-sm">
            <EditIcon size={18} /> Edit
          </Link>
        }
      />
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-mute">
            {formatDate(record.visit_date)} · {written ? "Written prescription" : "Photo"}
          </p>
          <Link href={`/patients/${p.id}`} className="text-2xl font-bold leading-tight tracking-tight underline-offset-4 hover:underline">
            {p.name}
          </Link>
          <p className="text-mute">{patientSummary(p, todayISO())}</p>
        </div>

        {written ? (
          <>
            <SharePdf recordId={record.id} fileName={prescriptionFileName(record)} patientName={p.name.split(" ")[0]} />
            {!pad && (
              <p className="text-sm text-mute">
                The PDF shows only your name.{" "}
                <Link href={`/account/prescription-pad?from=${here}`} className="font-semibold text-ink underline">
                  Set up your prescription pad
                </Link>
              </p>
            )}

            <div className="card divide-y-2 divide-line">
              {record.complaints && <Block title="Complaints">{record.complaints}</Block>}
              {record.diagnosis && <Block title="Diagnosis">{record.diagnosis}</Block>}
              {record.medicines.length > 0 && (
                <div className="px-5 py-4">
                  <p className="mb-2 text-xl font-bold">Rx</p>
                  <ol className="space-y-3">
                    {record.medicines.map((m, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="w-5 shrink-0 font-bold">{i + 1}.</span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{m.name}</span>
                          {medicineLine(m) && <span className="block text-sm">{medicineLine(m)}</span>}
                          {frequencyHint(m.frequency) && <span className="block text-xs text-mute">{frequencyHint(m.frequency)}</span>}
                          {m.notes && <span className="block text-sm italic text-mute">{m.notes}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {record.advice && <Block title="Advice">{record.advice}</Block>}
              {record.follow_up && <Block title="Follow-up">{formatDate(record.follow_up)}</Block>}
            </div>
          </>
        ) : (
          <PageGallery files={record.files} fileBase="/api/patient-files" />
        )}

        {record.notes && (
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-mute">{written ? "Private note" : "Note"}</h2>
            <p className="whitespace-pre-wrap rounded-3xl bg-soft px-5 py-4">{record.notes}</p>
          </section>
        )}

        <DeleteRecordButton id={record.id} patientId={p.id} />
      </div>
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-5 py-4">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-mute">{title}</p>
      <p className="whitespace-pre-wrap">{children}</p>
    </div>
  );
}
