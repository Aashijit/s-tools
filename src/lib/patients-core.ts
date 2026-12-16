// Patients: types and helpers shared by the server, the PDF and the browser.

import { formatDate } from "./format";

export type Sex = "male" | "female" | "other";

export const SEXES: { value: Sex; label: string; short: string }[] = [
  { value: "male", label: "Male", short: "M" },
  { value: "female", label: "Female", short: "F" },
  { value: "other", label: "Other", short: "O" },
];

export type Medicine = {
  name: string;
  dose: string;      // "500 mg", "1 tab", "10 ml"
  frequency: string; // "1-0-1", "SOS"…
  timing: string;    // "After food"…
  duration: string;  // "5 days"
  notes: string;
};

export const emptyMedicine = (): Medicine => ({ name: "", dose: "", frequency: "", timing: "", duration: "", notes: "" });

/** One tap each. Morning-Afternoon-Night, as doctors write them. */
export const FREQUENCIES = [
  { value: "1-0-0", hint: "Morning" },
  { value: "0-0-1", hint: "Night" },
  { value: "1-0-1", hint: "Morning & night" },
  { value: "1-1-1", hint: "3 times a day" },
  { value: "0-1-0", hint: "Afternoon" },
  { value: "1-1-1-1", hint: "4 times a day" },
  { value: "SOS", hint: "When needed" },
  { value: "Once a week", hint: "" },
];
export const TIMINGS = ["After food", "Before food", "Empty stomach", "At bedtime"];
export const DURATIONS = ["3 days", "5 days", "7 days", "10 days", "2 weeks", "1 month", "3 months", "Continue"];

export const frequencyHint = (f: string) => FREQUENCIES.find((x) => x.value === f)?.hint ?? "";

export type RecordKind = "photo" | "prescription";

/** Age today from the age told on a given day. */
export function currentAge(ageYears: number | null, notedOn: string | null, today: string) {
  if (ageYears == null) return null;
  if (!notedOn) return ageYears;
  const [y1, m1, d1] = notedOn.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  let years = y2 - y1;
  if (m2 < m1 || (m2 === m1 && d2 < d1)) years--;
  return ageYears + Math.max(0, years);
}

/** "34 y · F · 98765 43210" — the parts that are known. */
export function patientSummary(
  p: { age_years: number | null; age_noted_on: string | null; sex: string | null; phone?: string | null },
  today: string,
  withPhone = true,
) {
  const age = currentAge(p.age_years, p.age_noted_on, today);
  return [
    age != null ? `${age} y` : null,
    SEXES.find((s) => s.value === p.sex)?.short ?? null,
    withPhone ? p.phone : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Paracetamol 500 mg · 1-0-1 · After food · 5 days" */
export function medicineLine(m: Medicine) {
  return [m.dose, m.frequency, m.timing, m.duration].filter(Boolean).join(" · ");
}


/** "Prescription Asha Rao 16-12-2026.pdf" */
export const prescriptionFileName = (r: { visit_date: string; patient: { name: string } }) =>
  `Prescription ${r.patient.name} ${formatDate(r.visit_date).replace(/\//g, "-")}.pdf`
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, " ");
