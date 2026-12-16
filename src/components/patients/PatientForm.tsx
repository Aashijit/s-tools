"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/FormBits";
import { SEXES, type Sex } from "@/lib/patients-core";

export type PatientValues = { name: string; phone: string; age_years: string; sex: Sex | ""; notes: string };
export type SavedPatient = { id: string; name: string };

/**
 * Name, phone, age, sex and notes. Creates the patient (POST) or updates `id` (PATCH),
 * then calls `onSaved`.
 */
export function PatientForm({
  id, initial, submitLabel, onSaved, onCancel, compact,
}: {
  id?: string;
  initial?: Partial<PatientValues>;
  submitLabel: string;
  onSaved: (p: SavedPatient) => void;
  onCancel?: () => void;
  /** Inside the picker: no notes field until asked for. */
  compact?: boolean;
}) {
  const [v, setV] = useState<PatientValues>({ name: "", phone: "", age_years: "", sex: "", notes: "", ...initial });
  const [showNotes, setShowNotes] = useState(!compact || !!initial?.notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof PatientValues>(k: K, val: PatientValues[K]) => setV((p) => ({ ...p, [k]: val }));

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!v.name.trim()) {
      setError("Please enter the patient’s name");
      document.getElementById("patient-name")?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(id ? `/api/patients/${id}` : "/api/patients", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, sex: v.sex || null, age_years: v.age_years === "" ? null : Number(v.age_years) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      onSaved({ id: data.id ?? id, name: v.name.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setBusy(false);
    }
  }

  // A <div>, not a <form>: this sits inside other forms.
  return (
    <div className="space-y-4" onKeyDown={(e) => {
      if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); save(); }
    }}>
      <Field label="Name" htmlFor="patient-name" required>
        <input id="patient-name" value={v.name} onChange={(e) => set("name", e.target.value)} className="input bg-paper"
          autoComplete="off" autoCapitalize="words" maxLength={120} autoFocus={!v.name} placeholder="Patient’s full name" />
      </Field>
      <Field label="Phone" htmlFor="patient-phone" optional>
        <input id="patient-phone" type="tel" inputMode="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)}
          className="input bg-paper" autoComplete="off" maxLength={30} placeholder="e.g. 98765 43210" />
      </Field>
      <div className="grid grid-cols-[6.5rem_1fr] gap-3">
        <Field label="Age" htmlFor="patient-age">
          <input id="patient-age" inputMode="numeric" value={v.age_years}
            onChange={(e) => set("age_years", e.target.value.replace(/\D/g, "").slice(0, 3))}
            className="input bg-paper" placeholder="Years" autoComplete="off" />
        </Field>
        <div>
          <span className="field-label">Sex</span>
          <div role="radiogroup" aria-label="Sex" className="grid grid-cols-3 gap-1 rounded-2xl bg-soft p-1">
            {SEXES.map((s) => (
              <button key={s.value} type="button" role="radio" aria-checked={v.sex === s.value}
                onClick={() => set("sex", v.sex === s.value ? "" : s.value)}
                className={`min-h-11 rounded-xl text-sm font-semibold transition ${v.sex === s.value ? "bg-ink text-paper" : "bg-paper text-ink"}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {showNotes ? (
        <Field label="Allergies & conditions" htmlFor="patient-notes" optional>
          <textarea id="patient-notes" rows={2} value={v.notes} onChange={(e) => set("notes", e.target.value)}
            className="input bg-paper" maxLength={2000} placeholder="e.g. Allergic to penicillin · Diabetic" />
        </Field>
      ) : (
        <button type="button" onClick={() => setShowNotes(true)} className="text-sm font-semibold underline">
          + Allergies & conditions
        </button>
      )}
      {error && <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
      <div className={onCancel ? "grid grid-cols-[1fr_2fr] gap-3" : ""}>
        {onCancel && <button type="button" onClick={onCancel} className="btn btn-outline bg-paper">Cancel</button>}
        <button type="button" onClick={() => save()} disabled={busy} className="btn btn-primary w-full">
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </div>
  );
}

/** The edit page: save, then back to the patient. */
export function EditPatient({ id, initial }: { id: string; initial: PatientValues }) {
  const router = useRouter();
  return (
    <PatientForm
      id={id}
      initial={initial}
      submitLabel="Save changes"
      onCancel={() => router.back()}
      onSaved={() => { router.replace(`/patients/${id}`); router.refresh(); }}
    />
  );
}
