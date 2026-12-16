import type { ReactNode } from "react";

export function SectionTitle({ title, note }: { title: string; note?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-mute">{title}</h2>
      {note && <span className="text-sm text-mute">{note}</span>}
    </div>
  );
}

export function Field({
  label, htmlFor, hint, required, optional, children,
}: {
  label: string; htmlFor?: string; hint?: ReactNode; required?: boolean; optional?: boolean; children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="field-label">
        {label}
        {required && <span className="text-sun-deep"> *</span>}
        {optional && <span className="font-normal text-mute"> (optional)</span>}
      </label>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

/** Two or three mutually exclusive options, as one pill row. */
export function Segmented<T extends string>({
  value, onChange, options, label,
}: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-soft p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition ${value === o.value ? "bg-ink text-paper" : "text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
