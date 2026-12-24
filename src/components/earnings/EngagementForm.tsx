"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DateInput } from "@/components/DateInput";
import { Field, Segmented, SectionTitle } from "@/components/FormBits";
import { AlertIcon, PlusIcon, TrashIcon, XIcon } from "@/components/icons";
import {
  COLORS, DEFAULT_CURRENCY, KINDS, WEEKDAYS, crossesMidnight, durationHours, formatHours, formatMoney,
  netPerPatient, sessionAmount, type Engagement, type EngagementRates, type Kind,
} from "@/lib/earnings-core";

/* ───────────────────────── Types ───────────────────────── */

type Group = { key: string; days: number[]; start: string; end: string };
/** `auto`: the row a new engagement starts with; its date follows "Starts on" until it is changed. */
type Shift = { key: string; date: string; start: string; end: string; auto?: boolean };
export type ParentOption = { id: string; name: string };

const uid = () => Math.random().toString(36).slice(2);

const DEFAULT_TIMES: Record<Kind, [string, string]> = {
  chamber: ["17:00", "20:00"],
  hourly: ["09:00", "17:00"],
  salary: ["09:00", "17:00"],
  ot: ["10:00", "13:00"],
};

/** Weekly slots with the same times become one row of weekday chips. */
function toGroups(slots: Engagement["slots"]): Group[] {
  const map = new Map<string, Group>();
  for (const s of slots) {
    const k = `${s.start_time}|${s.end_time}`;
    const g = map.get(k) ?? { key: uid(), days: [], start: s.start_time, end: s.end_time };
    g.days.push(s.weekday);
    map.set(k, g);
  }
  return [...map.values()];
}

/* ───────────────────────── Form ───────────────────────── */

export function EngagementForm({
  initial,
  shifts: initialShifts = [],
  parents,
  today,
  usedColors = [],
}: {
  initial?: Engagement;
  shifts?: { date: string; start_time: string; end_time: string }[];
  parents: ParentOption[];
  today: string;
  /** Colours other engagements already use, so a new one stands out on the calendar. */
  usedColors?: string[];
}) {
  const router = useRouter();
  const editing = !!initial;

  const [kind, setKind] = useState<Kind>(initial?.kind ?? "chamber");
  const [f, setF] = useState({
    name: initial?.name ?? "",
    location: initial?.location ?? "",
    color: initial?.color ?? COLORS.find((c) => !usedColors.includes(c)) ?? COLORS[usedColors.length % COLORS.length],
    currency: initial?.currency ?? DEFAULT_CURRENCY,
    start_date: initial?.start_date ?? today,
    end_date: initial?.end_date ?? "",
    fee_per_patient: initial?.fee_per_patient?.toString() ?? "",
    commission_type: initial?.commission_type ?? "percent",
    commission_value: initial?.commission_value ? String(initial.commission_value) : "",
    expected_patients: initial?.expected_patients?.toString() ?? "",
    hourly_rate: initial?.hourly_rate?.toString() ?? "",
    ot_pay_mode: initial?.ot_pay_mode ?? "hourly",
    fixed_fee: initial?.fixed_fee?.toString() ?? "",
    parent_id: initial?.parent_id ?? "",
    monthly_salary: initial?.monthly_salary?.toString() ?? "",
    notes: initial?.notes ?? "",
  });
  const [recurring, setRecurring] = useState(initial?.is_recurring ?? true);
  const [groups, setGroups] = useState<Group[]>(() =>
    initial ? toGroups(initial.slots) : [{ key: uid(), days: [], start: DEFAULT_TIMES.chamber[0], end: DEFAULT_TIMES.chamber[1] }],
  );
  const [shifts, setShifts] = useState<Shift[]>(() =>
    initialShifts.map((s) => ({ key: uid(), date: s.date, start: s.start_time, end: s.end_time })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<string[] | null>(null);
  const [noDates, setNoDates] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => {
    setDirty(true);
    setConflicts(null);
    setNoDates(false);
  };
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    if (k === "start_date") setShifts((ss) => ss.map((s) => (s.auto ? { ...s, date: String(v) } : s)));
    touch();
  };

  function chooseRecurring(on: boolean, k: Kind = kind) {
    setRecurring(on);
    // Specific dates need at least one date: start a new engagement with its first day filled in.
    if (!on && !editing) {
      setShifts((ss) => (ss.length ? ss : [{ key: uid(), date: f.start_date, start: DEFAULT_TIMES[k][0], end: DEFAULT_TIMES[k][1], auto: true }]));
    }
    touch();
  }

  function chooseKind(k: Kind) {
    if (k === kind) return;
    // Move untouched default times along with the kind (17–20 for a chamber, 9–17 for a duty…).
    const [os, oe] = DEFAULT_TIMES[kind];
    setGroups((gs) => gs.map((g) => (g.start === os && g.end === oe ? { ...g, start: DEFAULT_TIMES[k][0], end: DEFAULT_TIMES[k][1] } : g)));
    if (!editing) {
      setShifts((ss) => ss.map((s) => (s.start === os && s.end === oe ? { ...s, start: DEFAULT_TIMES[k][0], end: DEFAULT_TIMES[k][1] } : s)));
      chooseRecurring(k !== "ot", k);
    }
    setKind(k);
    touch();
  }

  const updateGroup = (key: string, patch: Partial<Group>) => {
    setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)));
    touch();
  };
  const updateShift = (key: string, patch: Partial<Shift>) => {
    setShifts((ss) => ss.map((s) => (s.key === key ? { ...s, ...patch } : s)));
    touch();
  };

  const isRecurring = kind === "salary" || recurring;
  const slots = groups.flatMap((g) => g.days.map((weekday) => ({ weekday, start_time: g.start, end_time: g.end })));

  /* ── Live pay preview ── */

  const rates: EngagementRates = {
    id: "", kind, name: f.name, color: f.color, currency: f.currency || DEFAULT_CURRENCY,
    fee_per_patient: Number(f.fee_per_patient) || 0,
    commission_type: f.commission_type,
    commission_value: Number(f.commission_value) || 0,
    expected_patients: f.expected_patients === "" ? null : Number(f.expected_patients),
    hourly_rate: Number(f.hourly_rate) || 0,
    ot_pay_mode: f.ot_pay_mode,
    fixed_fee: Number(f.fixed_fee) || 0,
    monthly_salary: Number(f.monthly_salary) || 0,
  };
  const money = (n: number) => formatMoney(n, /^[A-Z]{3}$/.test(rates.currency) ? rates.currency : DEFAULT_CURRENCY);

  const preview = (() => {
    const weeklyHours = slots.reduce((h, s) => h + durationHours(s.start_time, s.end_time), 0);
    if (kind === "salary") return rates.monthly_salary ? `${money(rates.monthly_salary!)} a month` : null;
    if (!isRecurring || !slots.length) return null;
    const perWeek = slots.reduce(
      (sum, s) => sum + sessionAmount(rates, { status: "planned", start_time: s.start_time, end_time: s.end_time, patient_count: null, hours: null }, "estimate"),
      0,
    );
    const parts = [`${slots.length} session${slots.length === 1 ? "" : "s"} · ${formatHours(weeklyHours)} a week`];
    if (perWeek > 0) parts.push(`about ${money(Math.round((perWeek * 52) / 12))} a month`);
    return parts.join(" · ");
  })();

  /* ── Save ── */

  async function save(e?: React.FormEvent, force = false) {
    e?.preventDefault();
    setError(null);
    if (!f.name.trim()) {
      setError(kind === "chamber" ? "Please name the chamber." : "Please add the organisation’s name.");
      document.getElementById("name")?.focus();
      return;
    }
    if (!isRecurring && shifts.some((s) => !s.date)) {
      setError("Every date needs to be filled in as dd/mm/yyyy.");
      return;
    }
    if (isRecurring && kind !== "salary" && !slots.length) {
      setError("Pick at least one day of the week.");
      return;
    }
    if (!isRecurring && !shifts.length && !initial?.archived && !force) {
      setNoDates(true);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(editing ? `/api/earnings/engagements/${initial!.id}` : "/api/earnings/engagements", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind, ...f,
          start_date: f.start_date || today,
          end_date: f.end_date || null,
          parent_id: f.parent_id || null,
          is_recurring: isRecurring,
          slots: isRecurring ? slots : [],
          shifts: isRecurring ? [] : shifts.map((s) => ({ date: s.date, start_time: s.start, end_time: s.end })),
          force,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return router.push("/login");
      if (res.status === 409 && Array.isArray(data.conflicts)) {
        setConflicts(data.conflicts);
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      setDirty(false);
      router.replace("/earnings/engagements");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  const nameLabel = kind === "chamber" ? "Chamber name" : "Hospital or organisation";

  return (
    <form onSubmit={save} className="space-y-8 pb-40" noValidate>
      {/* ───── Kind ───── */}
      <section>
        <SectionTitle title="Type" />
        <div role="radiogroup" aria-label="Type of engagement" className="grid grid-cols-2 gap-3">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => chooseKind(k.value)}
              className={`rounded-3xl border-2 p-4 text-left transition active:scale-[0.98] ${
                kind === k.value ? "border-ink bg-ink text-paper" : "border-line bg-paper"
              }`}
            >
              <span className="block font-bold">{k.label}</span>
              <span className={`mt-0.5 block text-xs ${kind === k.value ? "text-paper/70" : "text-mute"}`}>{k.hint}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ───── Where ───── */}
      <section className="space-y-4">
        <SectionTitle title="Where" />
        <Field label={nameLabel} htmlFor="name" required>
          <input id="name" value={f.name} onChange={(e) => set("name", e.target.value)} className="input" maxLength={120}
            placeholder={kind === "chamber" ? "e.g. Sunrise Polyclinic" : "e.g. City Hospital"} autoComplete="off" />
        </Field>
        <Field label="Address or area" htmlFor="location" optional>
          <input id="location" value={f.location} onChange={(e) => set("location", e.target.value)} className="input" maxLength={160} />
        </Field>
      </section>

      {/* ───── Pay ───── */}
      <section className="space-y-4">
        <SectionTitle title="Pay" />
        {kind === "chamber" && (
          <>
            <Field label="Fee per patient" htmlFor="fee" required>
              <MoneyInput id="fee" value={f.fee_per_patient} onChange={(v) => set("fee_per_patient", v)} currency={f.currency} />
            </Field>
            <Field label="Chamber’s commission" hint="What the chamber keeps from each patient’s fee.">
              <div className="grid grid-cols-[1fr_1fr] gap-3">
                <Segmented label="Commission type" value={f.commission_type}
                  onChange={(v) => set("commission_type", v)}
                  options={[{ value: "percent", label: "%" }, { value: "fixed", label: "Fixed" }]} />
                <input aria-label="Commission" type="number" inputMode="decimal" min={0} step="0.01" value={f.commission_value}
                  onChange={(e) => set("commission_value", e.target.value)} className="input"
                  placeholder={f.commission_type === "percent" ? "e.g. 20" : "e.g. 100"} />
              </div>
            </Field>
            {rates.fee_per_patient! > 0 && (
              <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm">
                You keep <strong>{money(netPerPatient(rates))}</strong> per patient.
              </p>
            )}
            <Field label="Patients you usually see per session" htmlFor="expected" optional
              hint="Used to estimate earnings before you log the real count.">
              <input id="expected" type="number" inputMode="numeric" min={0} step={1} value={f.expected_patients}
                onChange={(e) => set("expected_patients", e.target.value)} className="input" placeholder="e.g. 15" />
            </Field>
          </>
        )}
        {kind === "hourly" && (
          <Field label="Hourly rate" htmlFor="rate" required>
            <MoneyInput id="rate" value={f.hourly_rate} onChange={(v) => set("hourly_rate", v)} currency={f.currency} />
          </Field>
        )}
        {kind === "salary" && (
          <Field label="Monthly salary" htmlFor="salary" required hint="Months you start or stop in are prorated by day.">
            <MoneyInput id="salary" value={f.monthly_salary} onChange={(v) => set("monthly_salary", v)} currency={f.currency} />
          </Field>
        )}
        {kind === "ot" && (
          <>
            <Field label="Paid">
              <Segmented label="How OT is paid" value={f.ot_pay_mode} onChange={(v) => set("ot_pay_mode", v)}
                options={[{ value: "hourly", label: "By the hour" }, { value: "fixed", label: "Fixed fee" }]} />
            </Field>
            {f.ot_pay_mode === "hourly" ? (
              <Field label="Hourly rate" htmlFor="rate" required>
                <MoneyInput id="rate" value={f.hourly_rate} onChange={(v) => set("hourly_rate", v)} currency={f.currency} />
              </Field>
            ) : (
              <Field label="Fee each time" htmlFor="fixed" required>
                <MoneyInput id="fixed" value={f.fixed_fee} onChange={(v) => set("fixed_fee", v)} currency={f.currency} />
              </Field>
            )}
            {parents.length > 0 && (
              <Field label="Part of" htmlFor="parent" optional hint="OT can overlap the hours of the engagement it belongs to.">
                <select id="parent" value={f.parent_id} onChange={(e) => set("parent_id", e.target.value)} className="input">
                  <option value="">Nothing — on its own</option>
                  {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
            )}
          </>
        )}
        <Field label="Currency" htmlFor="currency">
          <input id="currency" value={f.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())}
            maxLength={3} className="input w-28 uppercase" autoCapitalize="characters" />
        </Field>
      </section>

      {/* ───── Schedule ───── */}
      <section className="space-y-4">
        <SectionTitle title={kind === "salary" ? "Duty hours" : "When"} note={kind === "salary" ? "optional" : undefined} />
        {kind !== "salary" && (
          <Segmented label="Does it repeat?" value={recurring ? "yes" : "no"}
            onChange={(v) => chooseRecurring(v === "yes")}
            options={[{ value: "yes", label: "Every week" }, { value: "no", label: "Specific dates" }]} />
        )}

        {isRecurring ? (
          <div className="space-y-3">
            {groups.map((g, i) => (
              <div key={g.key} className="card space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{groups.length > 1 ? `Time ${i + 1}` : "Days"}</span>
                  {groups.length > 1 && (
                    <button type="button" onClick={() => { setGroups((gs) => gs.filter((x) => x.key !== g.key)); touch(); }}
                      className="btn btn-ghost btn-icon min-h-9 min-w-9" aria-label={`Remove time ${i + 1}`}>
                      <XIcon size={16} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Days of the week">
                  {WEEKDAYS.map((d) => {
                    const on = g.days.includes(d.value);
                    return (
                      <button key={d.value} type="button" aria-pressed={on} aria-label={d.short}
                        onClick={() => updateGroup(g.key, { days: on ? g.days.filter((x) => x !== d.value) : [...g.days, d.value].sort() })}
                        className={`flex h-11 items-center justify-center rounded-full border-2 text-sm font-bold transition ${
                          on ? "border-ink bg-ink text-paper" : "border-line"
                        }`}>
                        {d.short.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
                <TimeRange start={g.start} end={g.end} onChange={(start, end) => updateGroup(g.key, { start, end })} />
              </div>
            ))}
            <button type="button" className="btn btn-outline w-full"
              onClick={() => { setGroups((gs) => [...gs, { key: uid(), days: [], start: DEFAULT_TIMES[kind][0], end: DEFAULT_TIMES[kind][1] }]); touch(); }}>
              <PlusIcon size={20} /> Different times on other days
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {shifts.length === 0 && (
              <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">
                No dates yet. Add them here, or later from the calendar.
              </p>
            )}
            {shifts.map((s, i) => (
              <div key={s.key} className="card space-y-3 p-4">
                <div className="flex items-center gap-2">
                  <DateInput label={`Date of shift ${i + 1}`} value={s.date} min={editing ? today : f.start_date}
                    onChange={(v) => updateShift(s.key, { date: v, auto: false })} className="min-w-0 flex-1" />
                  <button type="button" onClick={() => { setShifts((ss) => ss.filter((x) => x.key !== s.key)); touch(); }}
                    className="btn btn-ghost btn-icon" aria-label={`Remove shift ${i + 1}`}>
                    <TrashIcon size={18} />
                  </button>
                </div>
                <TimeRange start={s.start} end={s.end} onChange={(start, end) => updateShift(s.key, { start, end })} />
              </div>
            ))}
            <button type="button" className="btn btn-outline w-full"
              onClick={() => {
                const last = shifts.at(-1);
                setShifts((ss) => [...ss, {
                  key: uid(), date: last?.date ?? (f.start_date > today ? f.start_date : today),
                  start: last?.start ?? DEFAULT_TIMES[kind][0], end: last?.end ?? DEFAULT_TIMES[kind][1],
                }]);
                touch();
              }}>
              <PlusIcon size={20} /> Add a date
            </button>
            {editing && <p className="field-hint">Shows upcoming dates that aren’t logged yet. Past and logged ones stay as they are.</p>}
          </div>
        )}

        {preview && <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{preview}</p>}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts on" htmlFor="start_date">
            <DateInput id="start_date" value={f.start_date} max={f.end_date || undefined}
              onChange={(v) => set("start_date", v)} />
          </Field>
          <Field label="Ends on" htmlFor="end_date" optional>
            <DateInput id="end_date" value={f.end_date} min={f.start_date || undefined}
              onChange={(v) => set("end_date", v)} />
          </Field>
        </div>
      </section>

      {/* ───── Look & notes ───── */}
      <section className="space-y-4">
        <SectionTitle title="Calendar colour" />
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Calendar colour">
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={f.color === c} aria-label={c}
              onClick={() => set("color", c)}
              className={`h-11 w-11 rounded-full border-4 transition ${f.color === c ? "border-ink scale-110" : "border-paper ring-2 ring-line"}`}
              style={{ background: c }} />
          ))}
        </div>
        <Field label="Notes" htmlFor="notes" optional>
          <textarea id="notes" rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="input" maxLength={5000} />
        </Field>
      </section>

      {editing && <DangerZone id={initial!.id} name={initial!.name} archived={initial!.archived} />}

      {/* ───── Sticky save bar ───── */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper">
        <div className="mx-auto max-w-xl px-5 py-3">
          {conflicts && (
            <div role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-semibold"><AlertIcon size={18} /> This clashes with other bookings</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                {conflicts.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </div>
          )}
          {noDates && (
            <div role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-semibold"><AlertIcon size={18} /> {editing ? "No upcoming dates" : "No dates added"}</p>
              <p className="mt-1.5">
                {editing ? "Nothing new" : "This engagement"} won’t appear on your dashboard or calendar until you add a date.
              </p>
            </div>
          )}
          {error && <p role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <Link href="/earnings/engagements" className="btn btn-outline">Cancel</Link>
            {conflicts || noDates ? (
              <button type="button" disabled={busy} onClick={() => save(undefined, true)} className="btn btn-sun">
                {busy ? "Saving…" : "Save anyway"}
              </button>
            ) : (
              <button type="submit" disabled={busy} className="btn btn-primary">
                {busy ? "Saving…" : editing ? "Save changes" : "Add engagement"}
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

/* ───────────────────────── Bits ───────────────────────── */

function MoneyInput({ id, value, onChange, currency }: { id: string; value: string; onChange: (v: string) => void; currency: string }) {
  return (
    <div className="relative">
      <input id={id} type="number" inputMode="decimal" min={0} step="0.01" value={value}
        onChange={(e) => onChange(e.target.value)} className="input pr-16" />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-mute">
        {currency || DEFAULT_CURRENCY}
      </span>
    </div>
  );
}

export function TimeRange({ start, end, onChange }: { start: string; end: string; onChange: (start: string, end: string) => void }) {
  const valid = start && end && start !== end;
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <input aria-label="Start time" type="time" value={start} onChange={(e) => onChange(e.target.value, end)} className="input min-w-0 px-3" />
        <span className="text-mute">to</span>
        <input aria-label="End time" type="time" value={end} onChange={(e) => onChange(start, e.target.value)} className="input min-w-0 px-3" />
      </div>
      <p className="field-hint">
        {!valid ? "Start and end can’t be the same." : `${formatHours(durationHours(start, end))}${crossesMidnight(start, end) ? " · ends the next day" : ""}`}
      </p>
    </div>
  );
}

function DangerZone({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function call(method: "PATCH" | "DELETE") {
    if (method === "DELETE" && !confirm(`Delete “${name}” with all its logged sessions? This can’t be undone. Archive it instead to keep the history.`)) return;
    setBusy(true);
    const res = await fetch(`/api/earnings/engagements/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "PATCH" ? JSON.stringify({ archived: !archived }) : undefined,
    });
    if (!res.ok) {
      setBusy(false);
      alert("Something went wrong. Please try again.");
      return;
    }
    router.replace("/earnings/engagements");
    router.refresh();
  }

  return (
    <section className="space-y-3 border-t-2 border-line pt-6">
      <button type="button" disabled={busy} onClick={() => call("PATCH")} className="btn btn-outline w-full">
        {archived ? "Restore to calendar" : "Archive — stop planning, keep history"}
      </button>
      <button type="button" disabled={busy} onClick={() => call("DELETE")} className="btn btn-danger w-full">
        <TrashIcon size={20} /> Delete engagement
      </button>
    </section>
  );
}
