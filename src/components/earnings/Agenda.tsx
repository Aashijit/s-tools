"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field, Segmented } from "@/components/FormBits";
import { AlertIcon, PlusIcon, XIcon } from "@/components/icons";
import {
  durationHours, formatDay, formatHours, formatMoney, formatTimeRange, kindLabel, needsLogging, sessionAmount,
  type EngagementRates, type Now, type Occurrence, type SessionStatus,
} from "@/lib/earnings-core";
import { TimeRange } from "./EngagementForm";

export type AgendaEngagement = EngagementRates & {
  archived: boolean;
  is_recurring: boolean;
  start_date: string;
  end_date: string | null;
};
export type AgendaDay = { date: string; items: Occurrence[] };

/**
 * A list of days with their blocks of work. Tapping a block opens a sheet to log it;
 * "Add" opens a sheet for a one-off shift on that day.
 */
export function Agenda({
  days,
  engagements,
  today,
  dayHeaders = true,
  hideEmptyDays = false,
  canAdd = true,
  now,
}: {
  days: AgendaDay[];
  engagements: AgendaEngagement[];
  today: string;
  dayHeaders?: boolean;
  hideEmptyDays?: boolean;
  /** Show the per-day "Add" button for one-off shifts. */
  canAdd?: boolean;
  /** The user's current time: a session is "Log it" once it has ended, not only once its day is over. */
  now?: Now;
}) {
  const byId = new Map(engagements.map((e) => [e.id, e]));
  const [open, setOpen] = useState<Occurrence | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const addable = engagements.filter((e) => !e.archived);

  return (
    <>
      <ol className="space-y-5">
        {days.map(({ date, items }) => {
          if (hideEmptyDays && !items.length) return null;
          const isToday = date === today;
          return (
            <li key={date}>
              {dayHeaders && (
                <div className="mb-2 flex items-center justify-between">
                  <h3 className={`text-sm font-bold ${isToday ? "" : "text-mute"}`}>
                    {isToday && <span className="mr-2 rounded-full bg-sun px-2 py-0.5 text-xs text-ink">Today</span>}
                    {formatDay(date, { weekday: "long", day: "numeric", month: "short" })}
                  </h3>
                  {canAdd && addable.length > 0 && (
                    <button type="button" onClick={() => setAdding(date)} className="chip min-h-9 px-3"
                      aria-label={`Add a shift on ${formatDay(date)}`}>
                      <PlusIcon size={16} /> Add
                    </button>
                  )}
                </div>
              )}
              {items.length === 0 ? (
                <p className="rounded-2xl border-2 border-dashed border-line px-4 py-3 text-sm text-mute">Free</p>
              ) : (
                <ul className="space-y-2">
                  {items.map((o) => {
                    const e = byId.get(o.engagement_id);
                    return e ? (
                      <li key={o.key}><OccurrenceCard o={o} e={e} today={today} now={now} onOpen={() => setOpen(o)} /></li>
                    ) : null;
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      {open && byId.get(open.engagement_id) && (
        <SessionSheet o={open} e={byId.get(open.engagement_id)!} onClose={() => setOpen(null)} />
      )}
      {adding && <AddShiftSheet date={adding} engagements={addable} onClose={() => setAdding(null)} />}
    </>
  );
}

/* ───────────────────────── Card ───────────────────────── */

function OccurrenceCard({ o, e, today, now, onOpen }: {
  o: Occurrence; e: AgendaEngagement; today: string; now?: Now; onOpen: () => void;
}) {
  const money = (n: number) => formatMoney(n, e.currency);
  let badge: React.ReactNode;
  if (o.status === "cancelled") badge = <span className="text-sm font-semibold text-mute line-through">Cancelled</span>;
  else if (o.status === "done") badge = <span className="text-sm font-bold">{e.kind === "salary" ? "Done ✓" : `✓ ${money(o.earned)}`}</span>;
  else if (needsLogging(e, o, today, now)) badge = <span className="rounded-full bg-sun px-2.5 py-1 text-xs font-bold text-ink">Log it</span>;
  else if (o.projected > 0) badge = <span className="text-sm text-mute">~{money(o.projected)}</span>;

  const detail =
    o.status === "done" && e.kind === "chamber" && o.patient_count != null
      ? `${o.patient_count} patient${o.patient_count === 1 ? "" : "s"}`
      : o.hours != null ? formatHours(o.hours) : kindLabel(e.kind);

  return (
    <button type="button" onClick={onOpen}
      className={`card flex w-full items-stretch gap-3 overflow-hidden p-0 text-left active:scale-[0.99] active:bg-soft ${o.status === "cancelled" ? "opacity-60" : ""}`}>
      <span className="w-1.5 shrink-0" style={{ background: e.color }} aria-hidden />
      <span className="min-w-0 flex-1 py-3">
        <span className="block truncate font-bold">{e.name}</span>
        <span className="block text-sm text-mute">
          {formatTimeRange(o.start_time, o.end_time)} · {detail}
          {!o.slot_id && e.is_recurring && o.status !== "cancelled" && " · extra"}
        </span>
        {o.overlaps.length > 0 && (
          <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-sun-deep">
            <AlertIcon size={14} /> Overlaps {o.overlaps.join(", ")}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center pr-4">{badge}</span>
    </button>
  );
}

/* ───────────────────────── Sheets ───────────────────────── */

export function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && close.current();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(ev) => ev.stopPropagation()}
        className="pb-safe max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] bg-paper">
        <div className="sticky top-0 z-10 flex items-start gap-3 bg-paper px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-bold">{title}</h2>
            {subtitle && <p className="text-sm text-mute">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Close"><XIcon /></button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

export function SessionSheet({ o, e, onClose }: { o: Occurrence; e: AgendaEngagement; onClose: () => void }) {
  const router = useRouter();
  const [status, setStatus] = useState<SessionStatus>(o.status === "planned" ? "done" : o.status);
  const [start, setStart] = useState(o.start_time);
  const [end, setEnd] = useState(o.end_time);
  const [patients, setPatients] = useState(o.patient_count?.toString() ?? "");
  const [hours, setHours] = useState(o.hours?.toString() ?? "");
  // Keep a stored amount (manual, or priced with older rates) unless the user changes it.
  const [amount, setAmount] = useState(() =>
    o.status === "done" && o.earned !== sessionAmount(e, o, "actual") ? String(o.earned) : "",
  );
  const [notes, setNotes] = useState(o.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const perHour = e.kind === "hourly" || (e.kind === "ot" && e.ot_pay_mode === "hourly");
  const work = {
    status, start_time: start, end_time: end,
    patient_count: patients === "" ? null : Number(patients),
    hours: hours === "" ? null : Number(hours),
  };
  const calculated = sessionAmount(e, work, status === "done" ? "actual" : "estimate");
  const money = (n: number) => formatMoney(n, e.currency);

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    const res = method === "DELETE"
      ? await fetch(`/api/earnings/sessions/${o.session_id}`, { method })
      : await fetch("/api/earnings/sessions", {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: o.session_id, engagement_id: e.id, slot_id: o.slot_id, date: o.date,
            start_time: start, end_time: end, status,
            patient_count: e.kind === "chamber" ? patients : null,
            hours: perHour ? hours : null,
            amount: status === "done" && amount !== "" ? amount : null,
            notes,
          }),
        });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not save. Please try again.");
      setBusy(false);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Sheet title={e.name} subtitle={`${formatDay(o.date, { weekday: "long", day: "numeric", month: "long" })} · ${kindLabel(e.kind)}`} onClose={onClose}>
      <form className="space-y-5" onSubmit={(ev) => { ev.preventDefault(); send("POST"); }} noValidate>
        <Segmented label="Status" value={status} onChange={setStatus}
          options={[{ value: "planned", label: "Planned" }, { value: "done", label: "Done" }, { value: "cancelled", label: "Cancelled" }]} />

        {status !== "cancelled" && (
          <>
            <Field label="Time">
              <TimeRange start={start} end={end} onChange={(s, en) => { setStart(s); setEnd(en); }} />
            </Field>

            {e.kind === "chamber" && (
              <Field label="Patients seen" htmlFor="patients"
                hint={status === "planned" && e.expected_patients ? `Usually ${e.expected_patients}` : undefined}>
                <div className="grid grid-cols-[auto_1fr_auto] gap-2">
                  <button type="button" className="btn btn-ghost btn-icon h-13 w-13" aria-label="One fewer"
                    onClick={() => setPatients(String(Math.max(0, (Number(patients) || 0) - 1)))}>−</button>
                  <input id="patients" type="number" inputMode="numeric" min={0} step={1} value={patients}
                    onChange={(ev) => setPatients(ev.target.value)} className="input text-center text-lg font-bold"
                    placeholder={e.expected_patients?.toString() ?? "0"} />
                  <button type="button" className="btn btn-ghost btn-icon h-13 w-13" aria-label="One more"
                    onClick={() => setPatients(String((Number(patients) || 0) + 1))}>+</button>
                </div>
              </Field>
            )}

            {perHour && (
              <Field label="Hours worked" htmlFor="hours" optional
                hint={`Leave empty for the scheduled ${formatHours(durationHours(start, end))}.`}>
                <input id="hours" type="number" inputMode="decimal" min={0} max={24} step="0.25" value={hours}
                  onChange={(ev) => setHours(ev.target.value)} className="input" />
              </Field>
            )}

            {e.kind !== "salary" && (
              <div className="rounded-2xl bg-sun-soft px-4 py-3">
                <p className="text-sm text-mute">{status === "done" ? "You earned" : "You’d earn about"}</p>
                <p className="text-2xl font-bold">{money(status === "done" && amount !== "" ? Number(amount) || 0 : calculated)}</p>
              </div>
            )}

            {status === "done" && e.kind !== "salary" && (
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">Got paid a different amount?</summary>
                <div className="mt-3">
                  <input aria-label="Actual amount" type="number" inputMode="decimal" min={0} step="0.01" value={amount}
                    onChange={(ev) => setAmount(ev.target.value)} className="input" placeholder={String(calculated)} />
                </div>
              </details>
            )}
          </>
        )}

        <Field label="Notes" htmlFor="session-notes" optional>
          <input id="session-notes" value={notes} onChange={(ev) => setNotes(ev.target.value)} className="input" maxLength={2000}
            placeholder={status === "cancelled" ? "e.g. On leave" : ""} />
        </Field>

        {error && <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}

        <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Saving…" : "Save"}</button>
        {o.session_id && (
          <button type="button" disabled={busy} onClick={() => send("DELETE")} className="btn btn-ghost w-full">
            {o.slot_id ? "Reset to the plan" : "Remove this shift"}
          </button>
        )}
      </form>
    </Sheet>
  );
}

function AddShiftSheet({ date, engagements, onClose }: { date: string; engagements: AgendaEngagement[]; onClose: () => void }) {
  const router = useRouter();
  const usable = engagements.filter((e) => e.start_date <= date && (!e.end_date || date <= e.end_date));
  const [engagementId, setEngagementId] = useState(usable[0]?.id ?? "");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("13:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/earnings/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engagement_id: engagementId, date, start_time: start, end_time: end, status: "planned" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not save. Please try again.");
      setBusy(false);
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <Sheet title="Add a shift" subtitle={formatDay(date, { weekday: "long", day: "numeric", month: "long" })} onClose={onClose}>
      {usable.length === 0 ? (
        <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">No engagement is active on this day.</p>
      ) : (
        <form className="space-y-5" onSubmit={save} noValidate>
          <Field label="Engagement" htmlFor="add-engagement">
            <select id="add-engagement" value={engagementId} onChange={(ev) => setEngagementId(ev.target.value)} className="input">
              {usable.map((e) => <option key={e.id} value={e.id}>{e.name} · {kindLabel(e.kind)}</option>)}
            </select>
          </Field>
          <Field label="Time">
            <TimeRange start={start} end={end} onChange={(s, en) => { setStart(s); setEnd(en); }} />
          </Field>
          {error && <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
          <button type="submit" disabled={busy || !engagementId} className="btn btn-primary w-full">{busy ? "Saving…" : "Add shift"}</button>
        </form>
      )}
    </Sheet>
  );
}
