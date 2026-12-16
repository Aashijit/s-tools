"use client";

import { useRef, useState } from "react";
import { CalendarIcon } from "./icons";
import { formatDate, parseDMY } from "@/lib/format";

const toText = (iso: string) => (iso ? formatDate(iso) : "");

/** Inserts the slashes as you type digits: 01122026 → 01/12/2026. */
function mask(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return d;
}

/**
 * A date field that always reads dd/mm/yyyy, whatever the browser's locale
 * (the native date input follows the OS and often shows mm/dd/yyyy).
 * Type the digits, or tap the calendar button for the native picker.
 * `value` and `onChange` use ISO "YYYY-MM-DD", or "" when empty or incomplete.
 */
export function DateInput({
  id, value, onChange, min, max, label, className = "",
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  /** Accessible name when there's no <label htmlFor>. */
  label?: string;
  className?: string;
}) {
  const [text, setText] = useState(() => toText(value));
  const [prev, setPrev] = useState(value);
  const [touched, setTouched] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // Follow changes made from outside (e.g. a "Last 7 days" button), but keep half-typed text.
  if (value !== prev) {
    setPrev(value);
    if ((parseDMY(text) ?? "") !== value) setText(toText(value));
  }

  const iso = parseDMY(text);
  const outOfRange = iso && ((min && iso < min) || (max && iso > max));
  const problem = touched && text !== "" && (!iso ? "Use dd/mm/yyyy" : outOfRange
    ? (min && iso < min ? `Must be on or after ${formatDate(min)}` : `Must be on or before ${formatDate(max)}`)
    : null);

  function openPicker() {
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  }

  return (
    <div className={className}>
      <div className="relative">
        <input
          id={id}
          aria-label={label}
          aria-invalid={!!problem}
          value={text}
          onChange={(e) => {
            const t = mask(e.target.value);
            setText(t);
            onChange(parseDMY(t) ?? "");
          }}
          onBlur={() => setTouched(true)}
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          maxLength={10}
          autoComplete="off"
          className={`input min-w-0 pr-12 ${problem ? "border-danger focus:border-danger" : ""}`}
        />
        <button
          type="button"
          onClick={openPicker}
          aria-label="Pick from calendar"
          className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-mute hover:bg-soft"
        >
          <CalendarIcon size={20} />
        </button>
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={value}
          min={min}
          max={max}
          onChange={(e) => {
            setText(toText(e.target.value));
            setTouched(true);
            onChange(e.target.value);
          }}
          className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
        />
      </div>
      {problem && <p className="mt-1 text-xs font-medium text-danger">{problem}</p>}
    </div>
  );
}
