"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fieldSuggestions, type CategoryOption, type Member } from "@/lib/constants";
import { StarIcon, XIcon } from "@/components/icons";
import { PhotoPagesEditor, usePhotoPages, usePickers } from "@/components/PhotoPages";
import { Field, SectionTitle } from "@/components/FormBits";
import { DateInput } from "@/components/DateInput";
import { CategoryPicker, MemberPicker } from "./Pickers";

/* ───────────────────────── Types ───────────────────────── */

export type FormInitial = {
  id: string;
  title: string;
  category: string;
  holder_id: string | null;
  issue_date: string | null;
  valid_from: string | null;
  expiry_date: string | null;
  remind_days: number;
  notes: string | null;
  is_favorite: boolean;
  tags: string[];
  fields: { label: string; value: string }[];
  files: { id: string; mime_type: string; original_name: string | null; size_bytes: number; has_thumb: boolean }[];
};

type Detail = { key: string; label: string; value: string };

const REMIND_OPTIONS = [7, 14, 30, 60, 90];
const uid = () => Math.random().toString(36).slice(2);

/* ───────────────────────── Form ───────────────────────── */

export function DocumentForm({
  initial,
  tagSuggestions,
  categories,
  members,
}: {
  initial?: FormInitial;
  tagSuggestions: string[];
  categories: CategoryOption[];
  members: Member[];
}) {
  const router = useRouter();
  const editing = !!initial;

  const [f, setF] = useState({
    title: initial?.title ?? "",
    category: initial?.category ?? "other",
    holder_id: initial?.holder_id ?? "",
    issue_date: initial?.issue_date ?? "",
    valid_from: initial?.valid_from ?? "",
    expiry_date: initial?.expiry_date ?? "",
    remind_days: initial?.remind_days ?? 30,
    notes: initial?.notes ?? "",
    is_favorite: initial?.is_favorite ?? false,
  });
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [details, setDetails] = useState<Detail[]>(() =>
    (initial?.fields ?? []).map((d) => ({ key: uid(), label: d.label, value: d.value })),
  );
  const [docId, setDocId] = useState<string | null>(initial?.id ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const pageState = usePhotoPages(initial?.files, "/api/files", () => setDirty(true));
  const pickers = usePickers(pageState.add);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  };

  /* ── Save ── */

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.title.trim()) {
      setError("Please give the document a name.");
      document.getElementById("title")?.focus();
      return;
    }
    if (f.valid_from && f.expiry_date && f.valid_from > f.expiry_date) {
      setError("“Valid from” must be before the expiry date.");
      return;
    }
    const blank = details.find((d) => d.label.trim() && !d.value.trim());
    if (blank) {
      setError(`Please fill in “${blank.label.trim()}” or remove it.`);
      document.getElementById(`detail-${blank.key}`)?.focus();
      return;
    }
    if (pageState.processing) return;

    const payload = {
      ...f,
      holder_id: f.holder_id || null,
      tags,
      fields: details.map(({ label, value }) => ({ label, value })),
      removeFileIds: pageState.removed,
    };

    try {
      // 1. Save details
      setBusy("Saving details…");
      let id = docId;
      const res = await fetch(id ? `/api/documents/${id}` : "/api/documents", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) return router.push("/login");
      if (!res.ok) throw new Error(data.error || "Could not save. Please try again.");
      id = data.id as string;
      setDocId(id);
      pageState.clearRemoved();

      // 2. Upload new pages, then save their order
      await pageState.upload(`/api/documents/${id}/files`, setBusy);

      setDirty(false);
      router.replace(`/documents/${id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(null);
    }
  }

  const { pages, processing } = pageState;

  return (
    <form onSubmit={save} className="space-y-8 pb-28" noValidate>
      {/* ───── Pages ───── */}
      <section>
        <SectionTitle title="Pages" note={pages.length ? `${pages.length} ${pages.length === 1 ? "page" : "pages"}` : undefined} />

        <PhotoPagesEditor
          state={pageState}
          pickers={pickers}
          hint="Multi-page document? Take one photo per page. You can reorder them afterwards."
        />
      </section>

      {/* ───── Basics ───── */}
      <section className="space-y-4">
        <SectionTitle title="Details" />
        <Field label="Name" htmlFor="title" required>
          <input id="title" value={f.title} onChange={(e) => set("title", e.target.value)}
            placeholder="e.g. Medical council registration, Passport" className="input" autoComplete="off" maxLength={200} />
        </Field>

        <Field label="Category" htmlFor="category">
          <CategoryPicker id="category" value={f.category} onChange={(v) => set("category", v)} options={categories} />
        </Field>

        <Field label="Tags" hint="Type and press Enter. Tags make searching fast.">
          <TagInput value={tags} onChange={(t) => { setTags(t); setDirty(true); }} suggestions={tagSuggestions} />
        </Field>

        <Field label="Belongs to" htmlFor="holder" hint="Whose document is this? Add family members once, then pick them.">
          <MemberPicker id="holder" value={f.holder_id} onChange={(v) => set("holder_id", v)} members={members} />
        </Field>
      </section>

      {/* ───── Dates & validity ───── */}
      <section className="space-y-4">
        <SectionTitle title="Dates & validity" />
        <Field label="Issue date" htmlFor="issue_date" hint="When the document was issued or signed.">
          <DateInput id="issue_date" value={f.issue_date} onChange={(v) => set("issue_date", v)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valid from" htmlFor="valid_from">
            <DateInput id="valid_from" value={f.valid_from} max={f.expiry_date || undefined}
              onChange={(v) => set("valid_from", v)} />
          </Field>
          <Field label="Expires on" htmlFor="expiry_date" optional>
            <DateInput id="expiry_date" value={f.expiry_date} min={f.valid_from || undefined}
              onChange={(v) => set("expiry_date", v)} />
          </Field>
        </div>
        {f.expiry_date ? (
          <Field label="Warn me before it expires">
            <div className="flex flex-wrap gap-2">
              {REMIND_OPTIONS.map((d) => (
                <button key={d} type="button" onClick={() => set("remind_days", d)}
                  className={`chip ${f.remind_days === d ? "chip-on" : ""}`}>
                  {d < 30 ? `${d} days` : d === 30 ? "1 month" : `${d / 30} months`}
                </button>
              ))}
            </div>
          </Field>
        ) : (
          <p className="field-hint -mt-2">Leave “Expires on” empty if it never expires.</p>
        )}
      </section>

      {/* ───── More details: name + value pairs ───── */}
      <section className="space-y-4">
        <SectionTitle title="More details" note="optional" />
        <DetailsEditor
          details={details}
          suggestions={fieldSuggestions(f.category)}
          onChange={(d) => { setDetails(d); setDirty(true); }}
        />
        <Field label="Notes" htmlFor="notes" optional>
          <textarea id="notes" rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="input" maxLength={5000} />
        </Field>
      </section>

      <button type="button" onClick={() => set("is_favorite", !f.is_favorite)} aria-pressed={f.is_favorite}
        className={`btn w-full ${f.is_favorite ? "btn-primary" : "btn-ghost"}`}>
        <StarIcon filled={f.is_favorite} className={f.is_favorite ? "text-sun" : ""} />
        {f.is_favorite ? "Starred" : "Star this document"}
      </button>

      {/* ───── Sticky save bar ───── */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper">
        <div className="mx-auto max-w-xl px-5 py-3">
          {(error ?? pageState.error) && (
            <p role="alert" className="mb-3 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium">{error ?? pageState.error}</p>
          )}
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <Link href={editing ? `/documents/${initial!.id}` : "/documents"} className="btn btn-outline">Cancel</Link>
            <button type="submit" disabled={!!busy || processing} className="btn btn-primary">
              {busy ?? (processing ? "Preparing photos…" : "Save document")}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

/* ───────────────────────── Bits ───────────────────────── */

/**
 * Free-form "name: value" details. Suggested names for the chosen category are
 * one tap away; any name can be typed.
 */
function DetailsEditor({
  details, suggestions, onChange,
}: {
  details: Detail[];
  suggestions: string[];
  onChange: (d: Detail[]) => void;
}) {
  const used = new Set(details.map((d) => d.label.trim().toLowerCase()));
  const unused = suggestions.filter((s) => !used.has(s.toLowerCase()));
  const update = (key: string, patch: Partial<Detail>) => onChange(details.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const add = (label = "") => {
    const key = uid();
    onChange([...details, { key, label, value: "" }]);
    // Focus the new row's value when the name is known, else its name.
    setTimeout(() => document.getElementById(label ? `detail-${key}` : `detail-label-${key}`)?.focus(), 0);
  };

  return (
    <div className="space-y-3">
      {details.map((d, i) => (
        <div key={d.key} className="card space-y-2 p-3">
          <div className="flex items-center gap-2">
            <input
              id={`detail-label-${d.key}`}
              aria-label={`Name of detail ${i + 1}`}
              list="detail-names"
              value={d.label}
              onChange={(e) => update(d.key, { label: e.target.value })}
              placeholder="Name, e.g. Registration number"
              maxLength={60}
              className="min-w-0 flex-1 bg-transparent px-1 text-sm font-semibold text-mute outline-none placeholder:font-normal focus:text-ink"
              autoComplete="off"
            />
            <button type="button" onClick={() => onChange(details.filter((x) => x.key !== d.key))}
              aria-label={`Remove ${d.label || `detail ${i + 1}`}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-mute hover:bg-soft">
              <XIcon size={16} />
            </button>
          </div>
          <input
            id={`detail-${d.key}`}
            aria-label={d.label || `Value of detail ${i + 1}`}
            value={d.value}
            onChange={(e) => update(d.key, { value: e.target.value })}
            className="input"
            maxLength={500}
            autoComplete="off"
          />
        </div>
      ))}
      <datalist id="detail-names">
        {suggestions.map((s) => <option key={s} value={s} />)}
      </datalist>

      {unused.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {unused.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="chip">+ {s}</button>
          ))}
        </div>
      )}
      <button type="button" onClick={() => add()} className="btn btn-outline w-full">
        + Add {details.length ? "another" : "a"} detail
      </button>
    </div>
  );
}

function TagInput({ value, onChange, suggestions }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[] }) {
  const [text, setText] = useState("");
  const has = (t: string) => value.some((v) => v.toLowerCase() === t.toLowerCase());

  const add = (raw: string) => {
    const parts = raw.split(",").map((t) => t.trim().replace(/^#/, "").replace(/\s+/g, " ")).filter(Boolean);
    const next = [...value];
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 40));
    onChange(next.slice(0, 30));
    setText("");
  };

  const matches = suggestions
    .filter((s) => !has(s) && (!text || s.toLowerCase().includes(text.toLowerCase())))
    .slice(0, 8);

  return (
    <div>
      <div className="flex min-h-13 flex-wrap items-center gap-2 rounded-2xl border-2 border-line px-3 py-2 focus-within:border-ink">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-ink py-1 pl-3 pr-1 text-sm font-medium text-paper">
            #{t}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== t))} aria-label={`Remove tag ${t}`}
              className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/20">
              <XIcon size={14} strokeWidth={2.5} />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (text.trim()) add(text); }
            if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)}
          enterKeyHint="done"
          placeholder={value.length ? "Add more…" : "e.g. tax, house, 2026"}
          className="min-w-[8rem] flex-1 bg-transparent py-1.5 text-base outline-none"
          autoCapitalize="none"
        />
      </div>
      {matches.length > 0 && (
        <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
          {matches.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="chip">+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}
