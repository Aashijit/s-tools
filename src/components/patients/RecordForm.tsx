"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DateInput } from "@/components/DateInput";
import { Field, SectionTitle } from "@/components/FormBits";
import { CameraIcon, PenIcon, RepeatIcon, XIcon } from "@/components/icons";
import { PhotoPagesEditor, usePhotoPages, usePickers, type ServerFile } from "@/components/PhotoPages";
import { formatDate, todayISO } from "@/lib/format";
import {
  DURATIONS, FREQUENCIES, TIMINGS, emptyMedicine, frequencyHint, type Medicine, type RecordKind,
} from "@/lib/patients-core";

export type RecordInitial = {
  id: string;
  kind: RecordKind;
  visit_date: string;
  complaints: string | null;
  diagnosis: string | null;
  medicines: Medicine[];
  advice: string | null;
  follow_up: string | null;
  notes: string | null;
  files: ServerFile[];
};

export type LastPrescription = {
  visit_date: string;
  complaints: string | null;
  diagnosis: string | null;
  medicines: Medicine[];
  advice: string | null;
} | null;

type Med = Medicine & { key: string };
const uid = () => Math.random().toString(36).slice(2);
const withKey = (m: Medicine): Med => ({ ...emptyMedicine(), ...m, key: uid() });

const FOLLOW_UPS = [
  { label: "3 days", days: 3 },
  { label: "1 week", days: 7 },
  { label: "2 weeks", days: 14 },
  { label: "1 month", days: 30 },
];
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Log a record for a patient. With no kind yet, asks "Photo or write?" first; the photo
 * button opens the camera straight away. Editing passes `initial` (its kind is fixed).
 */
export function RecordForm({
  patient, initialKind = null, initial, suggestions, last, padReady,
}: {
  patient: { id: string; name: string; summary: string };
  initialKind?: RecordKind | null;
  initial?: RecordInitial;
  suggestions: string[];
  last: LastPrescription;
  /** Whether the doctor has filled in their prescription pad. */
  padReady: boolean;
}) {
  const router = useRouter();
  const editing = !!initial;
  const [kind, setKind] = useState<RecordKind | null>(initial?.kind ?? initialKind);
  const [recordId, setRecordId] = useState<string | null>(initial?.id ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [f, setF] = useState({
    visit_date: initial?.visit_date ?? todayISO(),
    complaints: initial?.complaints ?? "",
    diagnosis: initial?.diagnosis ?? "",
    advice: initial?.advice ?? "",
    follow_up: initial?.follow_up ?? "",
    notes: initial?.notes ?? "",
  });
  const [meds, setMeds] = useState<Med[]>(() =>
    initial ? initial.medicines.map(withKey) : [withKey(emptyMedicine())],
  );

  const pageState = usePhotoPages(initial?.files, "/api/patient-files", () => setDirty(true));
  const pickers = usePickers(pageState.add);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setDirty(true);
  };
  const updateMed = (key: string, patch: Partial<Medicine>) => {
    setMeds((list) => list.map((m) => (m.key === key ? { ...m, ...patch } : m)));
    setDirty(true);
  };
  const addMed = () => {
    const m = withKey(emptyMedicine());
    setMeds((list) => [...list, m]);
    setTimeout(() => document.getElementById(`med-${m.key}`)?.focus(), 0);
  };

  function repeatLast() {
    if (!last) return;
    const typed = meds.some((m) => m.name.trim());
    if (typed && !confirm("Replace the medicines you’ve entered with the last prescription?")) return;
    setMeds(last.medicines.length ? last.medicines.map(withKey) : [withKey(emptyMedicine())]);
    setF((p) => ({
      ...p,
      diagnosis: p.diagnosis || last.diagnosis || "",
      advice: p.advice || last.advice || "",
    }));
    setDirty(true);
  }

  /* ── Save ── */

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (pageState.processing) return;
    if (kind === "photo" && pageState.pages.length === 0) {
      setError("Take a photo of the prescription first.");
      return;
    }
    const medicines = meds.filter((m) => Object.entries(m).some(([k, v]) => k !== "key" && v.trim()));
    if (kind === "prescription") {
      const unnamed = medicines.find((m) => !m.name.trim());
      if (unnamed) {
        setError("Please enter the medicine’s name, or remove it.");
        document.getElementById(`med-${unnamed.key}`)?.focus();
        return;
      }
      if (!medicines.length && !f.advice.trim() && !f.diagnosis.trim() && !f.complaints.trim()) {
        setError("Add at least one medicine or some advice.");
        return;
      }
    }

    const payload = {
      kind,
      ...f,
      follow_up: f.follow_up || null,
      medicines: medicines.map((m) => ({ name: m.name, dose: m.dose, frequency: m.frequency, timing: m.timing, duration: m.duration, notes: m.notes })),
      removeFileIds: pageState.removed,
    };

    try {
      setBusy("Saving…");
      let id = recordId;
      const res = await fetch(id ? `/api/patient-records/${id}` : `/api/patients/${patient.id}/records`, {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return router.push("/login");
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      id = data.id as string;
      setRecordId(id);
      pageState.clearRemoved();

      await pageState.upload(`/api/patient-records/${id}/files`, setBusy);

      setDirty(false);
      // A written prescription opens ready to share; photos go back to the history.
      router.replace(kind === "prescription" ? `/patients/${patient.id}/records/${id}` : `/patients/${patient.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(null);
    }
  }

  const header = (
    <div className="mb-6 flex items-center gap-3 rounded-3xl bg-soft p-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-bold text-sun">
        {patient.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{patient.name}</span>
        {patient.summary && <span className="block truncate text-sm text-mute">{patient.summary}</span>}
      </span>
      {!editing && (
        <Link href="/patients/log" className="text-sm font-semibold underline">Change</Link>
      )}
    </div>
  );

  /* ── Step 2: what to add ── */
  if (!kind) {
    return (
      <div>
        {header}
        <h2 className="mb-3 text-lg font-bold">What would you like to add?</h2>
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => { setKind("photo"); pickers.openCamera(); }}
            className="card flex items-center gap-4 p-5 text-left active:scale-[0.99] active:bg-soft"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-sun text-ink"><CameraIcon size={28} /></span>
            <span>
              <span className="block text-lg font-bold">Photo of prescription</span>
              <span className="block text-sm text-mute">Snap a paper prescription or report and save it to history</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setKind("prescription")}
            className="card flex items-center gap-4 p-5 text-left active:scale-[0.99] active:bg-soft"
          >
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-ink text-sun"><PenIcon size={26} /></span>
            <span>
              <span className="block text-lg font-bold">Write prescription</span>
              <span className="block text-sm text-mute">Type medicines here, save, and share as a PDF</span>
            </span>
          </button>
        </div>
        {!padReady && (
          <p className="mt-4 text-sm text-mute">
            Written prescriptions print your name at the top.{" "}
            <Link href={`/account/prescription-pad?from=/patients/${patient.id}/log`} className="font-semibold text-ink underline">
              Add your degrees, registration no. and clinic
            </Link>
          </p>
        )}
        {pickers.inputs}
      </div>
    );
  }

  const { processing } = pageState;
  const shownError = error ?? pageState.error;

  return (
    <form onSubmit={save} className="pb-32" noValidate>
      {header}

      <div className="space-y-8">
        {kind === "photo" ? (
          <section>
            <SectionTitle title="Photos" note={pageState.pages.length ? `${pageState.pages.length} added` : undefined} />
            <PhotoPagesEditor
              state={pageState}
              pickers={pickers}
              cameraLabel="Take photo of prescription"
              nextLabel="Add another page"
              hint="One photo per page. Reports and PDFs are fine too."
            />
          </section>
        ) : (
          <>
            {last && !editing && (
              <button type="button" onClick={repeatLast} className="btn btn-ghost w-full">
                <RepeatIcon size={20} /> Repeat last prescription ({formatDate(last.visit_date)})
              </button>
            )}

            <section className="space-y-4">
              <SectionTitle title="Complaints & diagnosis" note="optional" />
              <Field label="Complaints" htmlFor="complaints">
                <textarea id="complaints" rows={2} value={f.complaints} onChange={(e) => set("complaints", e.target.value)}
                  className="input" maxLength={2000} placeholder="e.g. Fever for 3 days, dry cough" />
              </Field>
              <Field label="Diagnosis" htmlFor="diagnosis">
                <input id="diagnosis" value={f.diagnosis} onChange={(e) => set("diagnosis", e.target.value)}
                  className="input" maxLength={1000} placeholder="e.g. Viral fever" autoComplete="off" />
              </Field>
            </section>

            <section className="space-y-3">
              <SectionTitle title="Medicines (Rx)" note={meds.length > 1 ? `${meds.length}` : undefined} />
              {meds.map((m, i) => (
                <MedicineCard
                  key={m.key}
                  index={i}
                  med={m}
                  onChange={(patch) => updateMed(m.key, patch)}
                  onRemove={() => { setMeds((l) => l.filter((x) => x.key !== m.key)); setDirty(true); }}
                />
              ))}
              <datalist id="medicine-names">
                {suggestions.map((s) => <option key={s} value={s} />)}
              </datalist>
              <button type="button" onClick={addMed} className="btn btn-outline w-full">
                + Add {meds.length ? "another" : "a"} medicine
              </button>
            </section>

            <section className="space-y-4">
              <SectionTitle title="Advice & follow-up" />
              <Field label="Advice" htmlFor="advice" optional>
                <textarea id="advice" rows={3} value={f.advice} onChange={(e) => set("advice", e.target.value)}
                  className="input" maxLength={3000} placeholder="e.g. Plenty of fluids, rest, light diet" />
              </Field>
              <Field label="Come back on" htmlFor="follow_up" optional>
                <div className="no-scrollbar -mx-5 mb-2 flex gap-2 overflow-x-auto px-5">
                  {FOLLOW_UPS.map((o) => {
                    const d = addDays(f.visit_date || todayISO(), o.days);
                    return (
                      <button key={o.label} type="button" onClick={() => set("follow_up", f.follow_up === d ? "" : d)}
                        className={`chip ${f.follow_up === d ? "chip-on" : ""}`}>
                        {o.label}
                      </button>
                    );
                  })}
                </div>
                <DateInput id="follow_up" value={f.follow_up} min={f.visit_date || undefined} onChange={(v) => set("follow_up", v)} />
              </Field>
            </section>
          </>
        )}

        <section className="space-y-4">
          <SectionTitle title="Visit" />
          <Field label="Date" htmlFor="visit_date">
            <DateInput id="visit_date" value={f.visit_date} max={todayISO()} onChange={(v) => set("visit_date", v)} />
          </Field>
          <Field label={kind === "photo" ? "Note" : "Private note"} htmlFor="notes" optional
            hint={kind === "prescription" ? "Only you see this; it is not printed." : undefined}>
            <textarea id="notes" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="input"
              maxLength={3000} placeholder={kind === "photo" ? "e.g. Blood report, prescribed by Dr Rao" : ""} />
          </Field>
        </section>

      </div>

      {/* ───── Sticky save bar ───── */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper">
        <div className="mx-auto max-w-xl px-5 py-3">
          {shownError && <p role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{shownError}</p>}
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            {editing || initialKind ? (
              <Link href={editing ? `/patients/${patient.id}/records/${initial!.id}` : `/patients/${patient.id}`} className="btn btn-outline">Cancel</Link>
            ) : (
              <button type="button" onClick={() => { setKind(null); setError(null); }} className="btn btn-outline">Back</button>
            )}
            <button type="submit" disabled={!!busy || processing} className="btn btn-primary">
              {busy ?? (processing ? "Preparing photos…" : kind === "photo" ? "Save to history" : editing ? "Save changes" : "Save prescription")}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

/* ───────────────────────── One medicine ───────────────────────── */

function MedicineCard({
  index, med, onChange, onRemove,
}: {
  index: number;
  med: Med;
  onChange: (patch: Partial<Medicine>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-paper">{index + 1}</span>
        <input
          id={`med-${med.key}`}
          list="medicine-names"
          value={med.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Medicine, e.g. Paracetamol"
          aria-label={`Medicine ${index + 1} name`}
          className="input min-h-12 min-w-0 flex-1 font-semibold"
          autoComplete="off"
          autoCapitalize="words"
          maxLength={120}
        />
        <button type="button" onClick={onRemove} aria-label={`Remove medicine ${index + 1}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-mute hover:bg-soft">
          <XIcon size={18} />
        </button>
      </div>
      <input
        value={med.dose}
        onChange={(e) => onChange({ dose: e.target.value })}
        placeholder="Dose, e.g. 500 mg · 1 tab · 5 ml"
        aria-label={`Medicine ${index + 1} dose`}
        className="input min-h-12"
        autoComplete="off"
        maxLength={60}
      />
      <ChipRow
        label="How often"
        value={med.frequency}
        options={FREQUENCIES.map((f) => f.value)}
        onChange={(frequency) => onChange({ frequency })}
        hint={frequencyHint(med.frequency)}
        custom="e.g. ½-0-1"
      />
      <ChipRow label="When" value={med.timing} options={TIMINGS} onChange={(timing) => onChange({ timing })} />
      <ChipRow label="For" value={med.duration} options={DURATIONS} onChange={(duration) => onChange({ duration })} custom="e.g. 4 days" />
      <input
        value={med.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
        placeholder="Note (optional), e.g. Stop if rash"
        aria-label={`Medicine ${index + 1} note`}
        className="input min-h-11 text-sm"
        autoComplete="off"
        maxLength={200}
      />
    </div>
  );
}

/** One tap on a preset; tap again to clear. `custom` adds a box for anything else. */
function ChipRow({
  label, value, options, onChange, hint, custom,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  hint?: string;
  custom?: string;
}) {
  const isPreset = options.includes(value);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-mute">
        {label}
        {hint && <span className="ml-2 normal-case tracking-normal text-ink">· {hint}</span>}
      </p>
      <div role="radiogroup" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o}
            onClick={() => onChange(value === o ? "" : o)}
            className={`chip min-h-9 px-3.5 ${value === o ? "chip-on" : ""}`}>
            {o}
          </button>
        ))}
        {custom ? (
          <input
            value={isPreset ? "" : value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={custom}
            aria-label={`${label}: other`}
            maxLength={40}
            className={`min-h-9 w-28 shrink-0 rounded-full border-2 px-3.5 text-sm outline-none focus:border-ink ${value && !isPreset ? "border-ink" : "border-line"}`}
          />
        ) : (
          value && !isPreset && <span className="chip chip-on min-h-9 px-3.5">{value}</span>
        )}
      </div>
    </div>
  );
}
