"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateInput } from "@/components/DateInput";
import { Field } from "@/components/FormBits";
import { PlusIcon } from "@/components/icons";
import { Sheet } from "@/components/earnings/Agenda";
import { TimeRange } from "@/components/earnings/EngagementForm";
import { useNow } from "@/components/earnings/useNow";
import { activeOn, isTime, kindLabel, minutes, type Kind } from "@/lib/earnings-core";

export type ShiftEngagement = { id: string; name: string; kind: Kind; start_date: string; end_date: string | null };

/** A shift can't start and end at the same time, so 24 hours is stored as 09:00–08:59 with 24 h worked. */
function minuteBefore(time: string) {
  const m = (minutes(time) + 1439) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Admin: "Add a shift" button and its sheet, for one user's engagements. */
export function AddShift({ userId, userName, engagements }: { userId: string; userName: string; engagements: ShiftEngagement[] }) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={!now} onClick={() => setOpen(true)} className="btn btn-sun w-full">
        <PlusIcon size={20} /> Add a shift
      </button>
      {open && now && (
        <AddShiftSheet userId={userId} userName={userName} engagements={engagements} today={now.date} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function AddShiftSheet({ userId, userName, engagements, today, onClose }: {
  userId: string; userName: string; engagements: ShiftEngagement[]; today: string; onClose: () => void;
}) {
  const router = useRouter();
  const [engagementId, setEngagementId] = useState("");
  const [date, setDate] = useState(today);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [fullDay, setFullDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const e = engagements.find((x) => x.id === engagementId);
    if (!e) return setError("Choose an engagement.");
    if (!date) return setError("Enter the date as dd/mm/yyyy.");
    if (!activeOn(e, date)) return setError("That date is outside the engagement’s start and end dates.");
    if (!isTime(start) || (!fullDay && !isTime(end))) return setError("Set a start and end time.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/shifts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          engagement_id: engagementId, date, start_time: start,
          end_time: fullDay ? minuteBefore(start) : end,
          hours: fullDay ? 24 : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      onClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <Sheet title="Add a shift" subtitle={`For ${userName} · recorded in the audit log`} onClose={onClose}>
      {engagements.length === 0 ? (
        <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">This user has no active engagements.</p>
      ) : (
        <form className="space-y-5" onSubmit={save} noValidate>
          <Field label="Engagement" htmlFor="shift-engagement" required>
            <select id="shift-engagement" value={engagementId} onChange={(ev) => setEngagementId(ev.target.value)} className="input">
              <option value="">Choose…</option>
              {engagements.map((e) => <option key={e.id} value={e.id}>{e.name} · {kindLabel(e.kind)}</option>)}
            </select>
          </Field>
          <Field label="Date" htmlFor="shift-date" required>
            <DateInput id="shift-date" value={date} onChange={setDate} />
          </Field>
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" checked={fullDay} onChange={(ev) => setFullDay(ev.target.checked)} className="h-5 w-5 accent-ink" />
            Full 24 hours
          </label>
          {fullDay ? (
            <Field label="Starts at" htmlFor="shift-start" hint="Runs for 24 hours, into the next day.">
              <input id="shift-start" type="time" value={start} onChange={(ev) => setStart(ev.target.value)} className="input" />
            </Field>
          ) : (
            <Field label="Time">
              <TimeRange start={start} end={end} onChange={(s, en) => { setStart(s); setEnd(en); }} />
            </Field>
          )}
          {error && <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
          <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Saving…" : "Add shift"}</button>
        </form>
      )}
    </Sheet>
  );
}
