"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SectionTitle } from "@/components/FormBits";
import type { Pad } from "@/lib/patients";

const FIELDS: { key: keyof Pad; label: string; placeholder: string; multiline?: boolean; hint?: string }[] = [
  { key: "doctor_name", label: "Name as printed", placeholder: "Dr Asha Rao" },
  { key: "qualifications", label: "Degrees", placeholder: "MBBS, MD (General Medicine)" },
  { key: "registration_no", label: "Registration number", placeholder: "e.g. KMC 123456" },
  { key: "clinic_name", label: "Clinic / hospital", placeholder: "Sunrise Clinic" },
  { key: "address", label: "Address", placeholder: "12 MG Road, Bengaluru 560001", multiline: true },
  { key: "phone", label: "Phone", placeholder: "080 1234 5678" },
  { key: "footer", label: "Bottom line", placeholder: "Mon–Sat 6–9 pm · Not valid for medico-legal purposes", multiline: true,
    hint: "Timings, or any note to print at the bottom." },
];

/** What is printed at the top of written prescriptions. */
export function PadForm({ initial, defaultName, back }: { initial: Pad | null; defaultName: string; back: string }) {
  const router = useRouter();
  const [v, setV] = useState<Record<keyof Pad, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, initial?.[f.key] ?? (f.key === "doctor_name" ? defaultName : "")])) as Record<keyof Pad, string>,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/prescription-pad", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
    });
    if (!res.ok) {
      setError("Could not save. Please try again.");
      setBusy(false);
      return;
    }
    router.replace(back);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4 pb-28" noValidate>
      <SectionTitle title="Printed on every prescription" />
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label} htmlFor={f.key} hint={f.hint}>
          {f.multiline ? (
            <textarea id={f.key} rows={2} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
              placeholder={f.placeholder} className="input" maxLength={300} />
          ) : (
            <input id={f.key} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
              placeholder={f.placeholder} className="input" maxLength={200} autoComplete="off" />
          )}
        </Field>
      ))}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper">
        <div className="mx-auto max-w-xl px-5 py-3">
          {error && <p role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <Link href={back} className="btn btn-outline">Cancel</Link>
            <button type="submit" disabled={busy} className="btn btn-primary">{busy ? "Saving…" : "Save"}</button>
          </div>
        </div>
      </div>
    </form>
  );
}
