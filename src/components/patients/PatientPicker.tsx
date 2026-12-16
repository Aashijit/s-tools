"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import { formatDate, todayISO } from "@/lib/format";
import { patientSummary, type Sex } from "@/lib/patients-core";
import { PatientForm } from "./PatientForm";

export type PickerPatient = {
  id: string;
  name: string;
  phone: string | null;
  sex: Sex | null;
  age_years: number | null;
  age_noted_on: string | null;
  last_visit: string | null;
};

/**
 * Step 1 of logging a record: type a name or phone, tap the patient. If they aren't
 * there, add them right here with what was typed already filled in.
 */
export function PatientPicker({ recent, total }: { recent: PickerPatient[]; total: number }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickerPatient[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(total === 0);
  const [going, setGoing] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (!query) return;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/patients?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (n === seq.current) setResults(data.items ?? []);
      } finally {
        if (n === seq.current) setLoading(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const list = q.trim() ? results ?? [] : recent;
  const typed = q.trim();
  const typedIsPhone = /^[\d\s+()-]{5,}$/.test(typed);
  const today = todayISO();

  const open = (id: string) => {
    setGoing(id);
    router.push(`/patients/${id}/log`);
  };

  if (adding) {
    return (
      <section className="rounded-3xl bg-soft p-4">
        <h2 className="mb-4 text-lg font-bold">New patient</h2>
        <PatientForm
          compact
          initial={typedIsPhone ? { phone: typed } : { name: typed }}
          submitLabel="Add & continue"
          onCancel={total > 0 ? () => setAdding(false) : undefined}
          onSaved={(p) => open(p.id)}
        />
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <SearchIcon className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 ${loading ? "animate-pulse text-sun-deep" : "text-mute"}`} />
        <input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (!e.target.value.trim()) setResults(null);
          }}
          enterKeyHint="search"
          placeholder="Type name or phone…"
          aria-label="Find a patient by name or phone"
          className="input pl-12 pr-12 text-lg [&::-webkit-search-cancel-button]:hidden"
          autoComplete="off"
        />
        {q && (
          <button type="button" onClick={() => { setQ(""); setResults(null); }} aria-label="Clear"
            className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full hover:bg-soft">
            <XIcon size={20} />
          </button>
        )}
      </div>

      <button type="button" onClick={() => setAdding(true)} className="btn btn-sun w-full">
        <PlusIcon size={20} strokeWidth={2.5} />
        {typed ? <span className="truncate">Add “{typed}” as new patient</span> : "New patient"}
      </button>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-mute">
          {typed ? (loading && !results ? "Searching…" : `${list.length} found`) : "Recent patients"}
        </h2>
        {list.length === 0 ? (
          typed && results ? (
            <p className="rounded-3xl bg-soft px-5 py-6 text-center text-mute">No patient matches “{typed}”.</p>
          ) : null
        ) : (
          <ul className="space-y-2">
            {list.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => open(p.id)}
                  disabled={!!going}
                  className={`card flex w-full items-center gap-3 p-3 text-left transition active:scale-[0.99] active:bg-soft ${going === p.id ? "bg-sun-soft" : ""}`}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-bold text-sun">
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-sm text-mute">
                      {[patientSummary(p, today), p.last_visit && `Last: ${formatDate(p.last_visit)}`].filter(Boolean).join(" · ") || "New"}
                    </span>
                  </span>
                  {going === p.id ? <span className="text-sm text-mute">Opening…</span> : <ChevronRight className="text-mute" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
