"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateInput } from "@/components/DateInput";
import { Field } from "@/components/FormBits";
import { WalletIcon } from "@/components/icons";
import { addMonths, formatDay, formatMoney, formatMonth, monthOf, type Payment } from "@/lib/earnings-core";
import { Sheet } from "./Agenda";
import { useNow } from "./useNow";

/** `due` is what's still unpaid for the month on screen. */
export type PaymentEngagement = { id: string; name: string; currency: string; archived: boolean; due: number };

/** "Received payment" button, plus the payments recorded for the month on screen. */
export function Payments({ month, engagements, payments }: {
  month: string; engagements: PaymentEngagement[]; payments: Payment[];
}) {
  const now = useNow();
  const [open, setOpen] = useState<Payment | "new" | null>(null);

  return (
    <section>
      <button type="button" disabled={!now} onClick={() => setOpen("new")} className="btn btn-sun w-full">
        <WalletIcon size={20} /> Received payment
      </button>
      {payments.length > 0 && (
        <>
          <h2 className="mb-3 mt-7 text-sm font-semibold uppercase tracking-wider text-mute">Payments for {formatMonth(month)}</h2>
          <ul className="card divide-y-2 divide-line overflow-hidden">
            {payments.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={!now} onClick={() => setOpen(p)} className="flex w-full items-center gap-3 px-5 py-4 text-left active:bg-soft">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-mute">
                      Received {formatDay(p.received_on, { day: "numeric", month: "short", year: "numeric" })}{p.notes && ` · ${p.notes}`}
                    </span>
                  </span>
                  <span className="font-bold">{formatMoney(p.amount, p.currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && now && (
        <PaymentSheet payment={open === "new" ? null : open} month={month} today={now.date} engagements={engagements} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

/** "Received payment" for one engagement: the sheet opens with it and its unpaid amount filled in. */
export function ReceivedPaymentButton({ month, engagementId, engagements }: {
  month: string; engagementId: string; engagements: PaymentEngagement[];
}) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  const engagement = engagements.find((e) => e.id === engagementId);
  return (
    <>
      <button type="button" disabled={!now} onClick={() => setOpen(true)} className="btn btn-ghost min-h-11 w-full text-sm"
        aria-label={`Received payment from ${engagement?.name}`}>
        <WalletIcon size={18} /> Received payment
      </button>
      {open && now && (
        <PaymentSheet payment={null} preset={engagement} month={month} today={now.date} engagements={engagements} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function PaymentSheet({ payment, preset, month, today, engagements, onClose }: {
  payment: Payment | null; preset?: PaymentEngagement; month: string; today: string; engagements: PaymentEngagement[]; onClose: () => void;
}) {
  const router = useRouter();
  const [engagementId, setEngagementId] = useState(payment?.engagement_id ?? preset?.id ?? (engagements.length === 1 ? engagements[0].id : ""));
  const [amount, setAmount] = useState(payment ? String(payment.amount) : preset?.due ? String(preset.due) : "");
  const [receivedOn, setReceivedOn] = useState(payment?.received_on ?? today);
  const [forMonth, setForMonth] = useState(month);
  const [notes, setNotes] = useState(payment?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const engagement = engagements.find((e) => e.id === engagementId);
  // The last 12 months, plus the one on screen if it's outside them.
  const months = Array.from({ length: 12 }, (_, i) => addMonths(monthOf(today), -i));
  if (!months.includes(month)) months.push(month);
  months.sort().reverse();
  const due = !payment && engagement && forMonth === month ? engagement.due : 0;

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError(null);
    try {
      const res = method === "DELETE"
        ? await fetch(`/api/earnings/payments/${payment!.id}`, { method })
        : await fetch("/api/earnings/payments", {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: payment?.id ?? null, engagement_id: engagementId, amount, received_on: receivedOn, for_month: forMonth, notes,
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
    <Sheet title={payment ? "Edit payment" : "Received payment"} onClose={onClose}>
      <form className="space-y-5" onSubmit={(ev) => { ev.preventDefault(); send("POST"); }} noValidate>
        <Field label="Who paid you" htmlFor="payment-engagement" required>
          <select id="payment-engagement" value={engagementId} onChange={(ev) => setEngagementId(ev.target.value)} className="input">
            <option value="">Choose…</option>
            {engagements.map((e) => <option key={e.id} value={e.id}>{e.name}{e.archived ? " (archived)" : ""}</option>)}
          </select>
        </Field>
        <Field label="For work done in" htmlFor="payment-month" required>
          <select id="payment-month" value={forMonth} onChange={(ev) => setForMonth(ev.target.value)} className="input">
            {months.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </select>
        </Field>
        <Field label={`Amount received${engagement ? ` (${engagement.currency})` : ""}`} htmlFor="payment-amount" required>
          <input id="payment-amount" type="number" inputMode="decimal" min={0} step="0.01" value={amount}
            onChange={(ev) => setAmount(ev.target.value)} className="input text-lg font-bold" />
          {due > 0 && Number(amount) !== due && (
            <button type="button" onClick={() => setAmount(String(due))} className="chip mt-2">
              Use unpaid amount: {formatMoney(due, engagement!.currency)}
            </button>
          )}
        </Field>
        <Field label="Date received" htmlFor="payment-date" required>
          <DateInput id="payment-date" value={receivedOn} onChange={setReceivedOn} max={today} />
        </Field>
        <Field label="Notes" htmlFor="payment-notes" optional>
          <input id="payment-notes" value={notes} onChange={(ev) => setNotes(ev.target.value)} className="input" maxLength={2000}
            placeholder="e.g. UPI, cash, reference number" />
        </Field>
        {error && <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? "Saving…" : "Save payment"}</button>
        {payment && (
          <button type="button" disabled={busy} onClick={() => send("DELETE")} className="btn btn-ghost w-full">Delete this payment</button>
        )}
      </form>
    </Sheet>
  );
}
