import { formatDate } from "@/lib/format";
import type { RecordDetail } from "@/lib/patients";
import { frequencyHint, medicineLine } from "@/lib/patients-core";

/** A written prescription's contents (complaints, diagnosis, Rx, advice, follow-up). Read-only. */
export function PrescriptionBody({ record }: { record: RecordDetail }) {
  return (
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
