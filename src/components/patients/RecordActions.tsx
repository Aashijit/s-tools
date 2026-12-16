"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DownloadIcon, ShareIcon, TrashIcon } from "@/components/icons";

/**
 * Share the prescription PDF to the patient (WhatsApp, email… via the phone's share sheet).
 * The PDF is fetched when the page opens, so the share sheet can open on the first tap
 * (browsers only allow it straight after a tap).
 */
export function SharePdf({ recordId, fileName, patientName }: { recordId: string; fileName: string; patientName: string }) {
  const url = `/api/patient-records/${recordId}/pdf`;
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("PDF failed"))))
      .then((b) => alive && setFile(new File([b], fileName, { type: "application/pdf" })))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [url, fileName]);

  const canShareFile = typeof navigator !== "undefined" && !!file && !!navigator.canShare?.({ files: [file] });

  async function share() {
    setNote(null);
    if (!file) return;
    if (canShareFile) {
      try {
        await navigator.share({ files: [file], title: fileName.replace(/\.pdf$/, "") });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setNote("Couldn’t open sharing. Use Download instead.");
      }
      return;
    }
    // Desktop browsers without file sharing: save it, then attach it anywhere.
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setNote("Saved to your downloads. Attach it in WhatsApp or email.");
  }

  return (
    <div className="rounded-3xl bg-sun-soft p-4">
      <p className="mb-3 font-semibold">Send this prescription to {patientName}</p>
      <button type="button" onClick={share} disabled={!file} className="btn btn-primary w-full text-lg">
        <ShareIcon /> {failed ? "PDF unavailable" : !file ? "Preparing PDF…" : canShareFile ? "Share PDF" : "Download PDF"}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <a href={url} target="_blank" rel="noopener" className="btn btn-outline bg-paper">View PDF</a>
        <a href={`${url}?download=1`} className="btn btn-outline bg-paper"><DownloadIcon size={20} /> Download</a>
      </div>
      {note && <p className="mt-3 text-sm" role="status">{note}</p>}
    </div>
  );
}

export function DeleteRecordButton({ id, patientId }: { id: string; patientId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (!confirm("Delete this record from the patient’s history? This can’t be undone.")) return;
    setBusy(true);
    const res = await fetch(`/api/patient-records/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setBusy(false);
      alert("Couldn’t delete. Please try again.");
      return;
    }
    router.replace(`/patients/${patientId}`);
    router.refresh();
  }

  return (
    <button type="button" onClick={onDelete} disabled={busy} className="btn btn-danger w-full">
      <TrashIcon size={20} /> {busy ? "Deleting…" : "Delete record"}
    </button>
  );
}

export function DeletePatientButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (!confirm(`Delete ${name} and their whole history, including photos? This can’t be undone.`)) return;
    setBusy(true);
    const res = await fetch(`/api/patients/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setBusy(false);
      alert("Couldn’t delete. Please try again.");
      return;
    }
    router.replace("/patients");
    router.refresh();
  }

  return (
    <button type="button" onClick={onDelete} disabled={busy} className="btn btn-danger w-full">
      <TrashIcon size={20} /> {busy ? "Deleting…" : "Delete patient"}
    </button>
  );
}
