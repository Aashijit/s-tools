"use client";

import { useState } from "react";
import { RELATIONS, relationLabel, type CategoryOption, type Member } from "@/lib/constants";

const NEW = "__new__";

/** Enter inside an inline "add" box adds, instead of submitting the surrounding form. */
const enterTo = (fn: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === "Enter") {
    e.preventDefault();
    fn();
  }
};

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
  return data as T;
}

/* ───────────────────────── Category ───────────────────────── */

export function CategoryPicker({
  id, value, onChange, options: initial,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  options: CategoryOption[];
}) {
  const [options, setOptions] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groups = [
    { key: "professional", label: "Professional" },
    { key: "personal", label: "Personal" },
    { key: "custom", label: "Your categories" },
  ] as const;

  async function add() {
    if (!name.trim()) return setError("Please name the category");
    setBusy(true);
    setError(null);
    try {
      const c = await post<{ value: string; label: string; builtin?: boolean }>("/api/categories", { name });
      if (!c.builtin && !options.some((o) => o.value === c.value)) {
        setOptions((o) => [...o, { value: c.value, label: c.label, group: "custom" }]);
      }
      onChange(c.value);
      setAdding(false);
      setName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <select
        id={id}
        value={adding ? NEW : value}
        onChange={(e) => {
          if (e.target.value === NEW) setAdding(true);
          else {
            setAdding(false);
            onChange(e.target.value);
          }
        }}
        className="input"
      >
        {groups.map((g) => {
          const list = options.filter((o) => o.group === g.key);
          return list.length ? (
            <optgroup key={g.key} label={g.label}>
              {list.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </optgroup>
          ) : null;
        })}
        <option value={NEW}>＋ Add a category…</option>
      </select>

      {!adding && options.find((o) => o.value === value)?.hint && (
        <p className="field-hint">{options.find((o) => o.value === value)!.hint}</p>
      )}

      {adding && (
        <div className="rounded-2xl bg-soft p-3">
          <div className="flex gap-2">
            <input
              autoFocus
              aria-label="New category name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={enterTo(add)}
              placeholder="e.g. Fellowship applications"
              maxLength={40}
              className="input min-w-0 flex-1 bg-paper"
            />
            <button type="button" onClick={add} disabled={busy} className="btn btn-primary px-4">
              {busy ? "…" : "Add"}
            </button>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
          <button type="button" onClick={() => { setAdding(false); setError(null); }} className="mt-2 text-sm font-semibold text-mute underline">
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Family member ───────────────────────── */

/** Name + relation, then "Add member". Used inside the picker and on the Account page. */
export function AddMemberForm({ onAdded, onCancel }: { onAdded: (m: Member) => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<string>("spouse");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    if (!name.trim()) return setError("Please enter a name");
    setBusy(true);
    setError(null);
    try {
      const m = await post<Member>("/api/family-members", { name, relation });
      setName("");
      onAdded(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-soft p-3">
      <input
        autoFocus
        aria-label="Family member's name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={enterTo(add)}
        placeholder="Name, e.g. Anita"
        maxLength={80}
        className="input bg-paper"
        autoComplete="off"
      />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Relation">
        {RELATIONS.map((r) => (
          <button key={r.value} type="button" role="radio" aria-checked={relation === r.value}
            onClick={() => setRelation(r.value)}
            className={`chip min-h-9 ${relation === r.value ? "chip-on" : "bg-paper"}`}>
            {r.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className={onCancel ? "grid grid-cols-[1fr_2fr] gap-2" : ""}>
        {onCancel && <button type="button" onClick={onCancel} className="btn btn-outline bg-paper">Cancel</button>}
        <button type="button" onClick={add} disabled={busy} className="btn btn-primary w-full">{busy ? "Adding…" : "Add member"}</button>
      </div>
    </div>
  );
}

export function MemberPicker({
  id, value, onChange, members: initial,
}: {
  id?: string;
  /** A member id, or "" for the user themselves. */
  value: string;
  onChange: (v: string) => void;
  members: Member[];
}) {
  const [members, setMembers] = useState(initial);
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-2">
      <select
        id={id}
        value={adding ? NEW : value}
        onChange={(e) => {
          if (e.target.value === NEW) setAdding(true);
          else {
            setAdding(false);
            onChange(e.target.value);
          }
        }}
        className="input"
      >
        <option value="">Me</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>{m.name} · {relationLabel(m.relation)}</option>
        ))}
        <option value={NEW}>＋ Add a family member…</option>
      </select>

      {adding && (
        <AddMemberForm
          onCancel={() => setAdding(false)}
          onAdded={(m) => {
            setMembers((list) => [...list.filter((x) => x.id !== m.id), m]);
            onChange(m.id);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}
