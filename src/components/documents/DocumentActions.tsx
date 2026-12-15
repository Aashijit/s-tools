"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { StarIcon, TrashIcon } from "@/components/icons";
import { toggleFavorite } from "./actions";

export function FavoriteButton({ id, favorite }: { id: string; favorite: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(favorite);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={optimistic ? "Unstar" : "Star"}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          await toggleFavorite(id, !optimistic);
        })
      }
      className="btn btn-ghost btn-icon"
    >
      <StarIcon filled={optimistic} className={optimistic ? "text-sun-deep" : ""} />
    </button>
  );
}

export function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (!confirm(`Delete “${title}” and all its pages? This can’t be undone.`)) return;
    setBusy(true);
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setBusy(false);
      alert("Couldn’t delete. Please try again.");
      return;
    }
    router.replace("/documents");
    router.refresh();
  }

  return (
    <button type="button" onClick={onDelete} disabled={busy} className="btn btn-danger w-full">
      <TrashIcon size={20} /> {busy ? "Deleting…" : "Delete document"}
    </button>
  );
}
