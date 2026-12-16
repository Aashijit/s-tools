"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TrashIcon } from "@/components/icons";
import { relationLabel, type Member } from "@/lib/constants";
import { AddMemberForm } from "./Pickers";

type Row = { id: string; title: string; subtitle: string; confirm: string };

function List({ rows, endpoint, empty }: { rows: Row[]; endpoint: string; empty: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function remove(r: Row) {
    if (!confirm(r.confirm)) return;
    setBusy(r.id);
    const res = await fetch(`${endpoint}/${r.id}`, { method: "DELETE" });
    setBusy(null);
    if (!res.ok) return alert("Couldn’t delete. Please try again.");
    router.refresh();
  }

  if (!rows.length) return <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-mute">{empty}</p>;
  return (
    <ul className="card divide-y-2 divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-5 py-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{r.title}</span>
            <span className="block text-xs text-mute">{r.subtitle}</span>
          </span>
          <button type="button" onClick={() => remove(r)} disabled={busy === r.id}
            className="btn btn-ghost btn-icon" aria-label={`Delete ${r.title}`}>
            <TrashIcon size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}

const docs = (n: number) => `${n} document${n === 1 ? "" : "s"}`;

export function FamilyMembers({ members }: { members: (Member & { documents: number })[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-3">
      <List
        endpoint="/api/family-members"
        empty="No family members yet. Add them here or while saving a document."
        rows={members.map((m) => ({
          id: m.id,
          title: m.name,
          subtitle: `${relationLabel(m.relation)} · ${docs(m.documents)}`,
          confirm: `Remove ${m.name}? Their ${docs(m.documents)} will stay, marked as yours.`,
        }))}
      />
      {adding ? (
        <AddMemberForm onCancel={() => setAdding(false)} onAdded={() => { setAdding(false); router.refresh(); }} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="btn btn-outline w-full">＋ Add a family member</button>
      )}
    </div>
  );
}

export function CustomCategories({ categories }: { categories: { id: string; name: string; documents: number }[] }) {
  return (
    <List
      endpoint="/api/categories"
      empty="You haven’t added any. Pick “＋ Add a category…” in a document’s category list."
      rows={categories.map((c) => ({
        id: c.id,
        title: c.name,
        subtitle: docs(c.documents),
        confirm: `Delete the category “${c.name}”? Its ${docs(c.documents)} will move to Other.`,
      }))}
    />
  );
}
