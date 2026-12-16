"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { SORTS, STATUSES, categoryLabel, categoryOptions, relationLabel, type Member } from "@/lib/constants";
import { DateInput } from "@/components/DateInput";
import { formatDate } from "@/lib/format";
import { FilterIcon, StarIcon, XIcon } from "@/components/icons";

type Props = {
  tags: { name: string; count: number }[];
  members: Member[];
  categories: { id: string; name: string }[];
};

const FILTER_KEYS = ["tags", "category", "status", "holder", "from", "to", "fav"] as const;

export function FilterBar({ tags, members, categories }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();

  const selectedTags = params.get("tags")?.split(",").filter(Boolean) ?? [];
  const status = params.get("status") ?? "";
  const fav = params.get("fav") === "1";
  const activeCount = FILTER_KEYS.filter((k) => params.get(k)).length;

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    next.delete("focus");
    next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  const toggleTag = (t: string) => {
    const lower = t.toLowerCase();
    const has = selectedTags.some((s) => s.toLowerCase() === lower);
    const list = has ? selectedTags.filter((s) => s.toLowerCase() !== lower) : [...selectedTags, t];
    update({ tags: list.join(",") || null });
  };

  // Removable chips for whatever is active.
  const active: { label: string; clear: () => void }[] = [
    ...selectedTags.map((t) => ({ label: `#${t}`, clear: () => toggleTag(t) })),
    ...(params.get("category") ? [{ label: categoryLabel(params.get("category")!, categories), clear: () => update({ category: null }) }] : []),
    ...(params.get("holder")
      ? [{
          label: params.get("holder") === "me" ? "Me" : (members.find((m) => m.id === params.get("holder"))?.name ?? "Family member"),
          clear: () => update({ holder: null }),
        }]
      : []),
    ...(params.get("from") || params.get("to")
      ? [{
          label: `Uploaded ${params.get("from") ? formatDate(params.get("from")) : "…"} – ${params.get("to") ? formatDate(params.get("to")) : "now"}`,
          clear: () => update({ from: null, to: null }),
        }]
      : []),
  ];

  return (
    <>
      <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-1">
        <button onClick={() => setOpen(true)} className={`chip ${activeCount ? "chip-on" : ""}`}>
          <FilterIcon size={18} /> Filters{activeCount ? ` · ${activeCount}` : ""}
        </button>
        <button onClick={() => update({ fav: fav ? null : "1" })} className={`chip ${fav ? "chip-on" : ""}`}>
          <StarIcon size={16} filled={fav} /> Starred
        </button>
        <button onClick={() => update({ status: status === "expiring" ? null : "expiring" })} className={`chip ${status === "expiring" ? "border-sun bg-sun text-ink" : ""}`}>
          Expiring soon
        </button>
        <button onClick={() => update({ status: status === "expired" ? null : "expired" })} className={`chip ${status === "expired" ? "chip-on" : ""}`}>
          Expired
        </button>
        {tags.slice(0, 8).map((t) => {
          const on = selectedTags.some((s) => s.toLowerCase() === t.name.toLowerCase());
          return (
            <button key={t.name} onClick={() => toggleTag(t.name)} className={`chip ${on ? "chip-on" : ""}`}>
              #{t.name}
            </button>
          );
        })}
      </div>

      {active.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {active.map((a) => (
            <button key={a.label} onClick={a.clear} className="inline-flex items-center gap-1 rounded-full bg-sun-soft px-3 py-1.5 text-sm font-medium">
              {a.label} <XIcon size={14} />
            </button>
          ))}
          <button
            onClick={() => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))}
            className="px-2 text-sm font-semibold underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      )}

      {open && createPortal(
        <FilterSheet
          tags={tags}
          members={members}
          categories={categories}
          params={params}
          onClose={() => setOpen(false)}
          onApply={(changes) => {
            update(changes);
            setOpen(false);
          }}
        />,
        document.body,
      )}
    </>
  );
}

function FilterSheet({
  tags, members, categories, params, onClose, onApply,
}: Props & {
  params: URLSearchParams;
  onClose: () => void;
  onApply: (changes: Record<string, string | null>) => void;
}) {
  const [sel, setSel] = useState<string[]>(params.get("tags")?.split(",").filter(Boolean) ?? []);
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [holder, setHolder] = useState(params.get("holder") ?? "");
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "newest");
  const [tagQuery, setTagQuery] = useState("");

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const isSel = (t: string) => sel.some((s) => s.toLowerCase() === t.toLowerCase());
  const shownTags = tags.filter((t) => t.name.toLowerCase().includes(tagQuery.toLowerCase()));

  // Quick upload-date ranges (computed once when the sheet opens)
  const [ranges] = useState(() => {
    const daysAgo = (n: number) => {
      const d = new Date(Date.now() - n * 864e5);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    };
    return [
      { label: "Last 7 days", from: daysAgo(7) },
      { label: "Last 30 days", from: daysAgo(30) },
      { label: "Last year", from: daysAgo(365) },
    ];
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] bg-paper"
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-xl font-bold">Filters</h2>
          <button onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Close"><XIcon /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-6">
          <Section title="Sort by">
            <div className="flex flex-wrap gap-2">
              {SORTS.map((s) => (
                <button key={s.value} onClick={() => setSort(s.value)} className={`chip ${sort === s.value ? "chip-on" : ""}`}>{s.label}</button>
              ))}
            </div>
          </Section>

          <Section title="Tags" hint={sel.length > 1 ? "Showing documents with all selected tags" : undefined}>
            {tags.length > 8 && (
              <input value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder="Find a tag…" className="input mb-3" />
            )}
            {tags.length === 0 ? (
              <p className="text-sm text-mute">No tags yet. Add tags when you save a document.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {shownTags.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => setSel(isSel(t.name) ? sel.filter((s) => s.toLowerCase() !== t.name.toLowerCase()) : [...sel, t.name])}
                    className={`chip ${isSel(t.name) ? "chip-on" : ""}`}
                  >
                    #{t.name} <span className="opacity-60">{t.count}</span>
                  </button>
                ))}
              </div>
            )}
          </Section>

          <Section title="Uploaded">
            <div className="mb-3 flex flex-wrap gap-2">
              {ranges.map((r) => (
                <button key={r.label} onClick={() => { setFrom(r.from); setTo(""); }} className={`chip ${from === r.from && !to ? "chip-on" : ""}`}>
                  {r.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="filter-from" className="field-label">From</label>
                <DateInput id="filter-from" value={from} max={to || undefined} onChange={setFrom} />
              </div>
              <div>
                <label htmlFor="filter-to" className="field-label">To</label>
                <DateInput id="filter-to" value={to} min={from || undefined} onChange={setTo} />
              </div>
            </div>
          </Section>

          <Section title="Validity">
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setStatus("")} className={`chip ${!status ? "chip-on" : ""}`}>Any</button>
              {STATUSES.map((s) => (
                <button key={s.value} onClick={() => setStatus(s.value)} className={`chip ${status === s.value ? "chip-on" : ""}`}>{s.label}</button>
              ))}
            </div>
          </Section>

          <Section title="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              <option value="">All categories</option>
              {(["professional", "personal", "custom"] as const).map((g) => {
                const list = categoryOptions(categories).filter((c) => c.group === g);
                return list.length ? (
                  <optgroup key={g} label={g === "custom" ? "Your categories" : g === "professional" ? "Professional" : "Personal"}>
                    {list.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
          </Section>

          {members.length > 0 && (
            <Section title="Belongs to">
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setHolder("")} className={`chip ${!holder ? "chip-on" : ""}`}>Anyone</button>
                <button onClick={() => setHolder("me")} className={`chip ${holder === "me" ? "chip-on" : ""}`}>Me</button>
                {members.map((m) => (
                  <button key={m.id} onClick={() => setHolder(m.id)} className={`chip ${holder === m.id ? "chip-on" : ""}`}>
                    {m.name} <span className="opacity-60">{relationLabel(m.relation)}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="grid grid-cols-[1fr_2fr] gap-3 border-t-2 border-line bg-paper px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <button
            onClick={() => { setSel([]); setCategory(""); setStatus(""); setHolder(""); setFrom(""); setTo(""); setSort("newest"); }}
            className="btn btn-outline"
          >
            Reset
          </button>
          <button
            onClick={() =>
              onApply({
                tags: sel.join(",") || null,
                category: category || null,
                status: status || null,
                holder: holder || null,
                from: from || null,
                to: to || null,
                sort: sort === "newest" ? null : sort,
              })
            }
            className="btn btn-primary"
          >
            Show results
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-sm font-semibold uppercase tracking-wider text-mute">{title}</h3>
      {children}
      {hint && <p className="field-hint mt-2">{hint}</p>}
    </section>
  );
}
