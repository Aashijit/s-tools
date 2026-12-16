"use client";

import { useEffect, useRef, useState } from "react";
import { formatBytes } from "@/lib/format";
import { prepareImage } from "@/lib/image";
import { CameraIcon, ChevronLeft, ChevronRight, ImageIcon, PdfIcon, XIcon } from "./icons";

/* Photos / PDFs picked in a form, prepared in the browser, then uploaded one by one. */

export type Page = {
  key: string;
  serverId?: string;
  mime: string;
  name: string;
  size: number;
  preview: string | null;
  blob?: Blob;
  thumb?: Blob;
  width?: number;
  height?: number;
  processing?: boolean;
};

export type ServerFile = { id: string; mime_type: string; original_name: string | null; size_bytes: number; has_thumb: boolean };

const uid = () => Math.random().toString(36).slice(2);

/**
 * Page list state for a form. `fileBase` serves saved files (e.g. "/api/files").
 * `onChange` is called whenever the user changes the pages (to mark the form dirty).
 */
export function usePhotoPages(initial: ServerFile[] | undefined, fileBase: string, onChange: () => void) {
  const [pages, setPages] = useState<Page[]>(
    () =>
      initial?.map((file) => ({
        key: file.id,
        serverId: file.id,
        mime: file.mime_type,
        name: file.original_name ?? "",
        size: file.size_bytes,
        preview: file.mime_type.startsWith("image/") ? `${fileBase}/${file.id}${file.has_thumb ? "?thumb=1" : ""}` : null,
      })) ?? [],
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => () => objectUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    onChange();
    for (const file of Array.from(list)) {
      const key = uid();
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (isPdf) {
        setPages((p) => [...p, { key, mime: "application/pdf", name: file.name, size: file.size, preview: null, blob: file }]);
        continue;
      }
      if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) {
        setError(`“${file.name}” isn’t a photo or PDF.`);
        continue;
      }
      setPages((p) => [...p, { key, mime: "image/jpeg", name: file.name, size: file.size, preview: null, processing: true }]);
      try {
        const img = await prepareImage(file);
        const preview = URL.createObjectURL(img.thumb);
        objectUrls.current.push(preview);
        setPages((p) =>
          p.map((pg) =>
            pg.key === key
              ? { ...pg, processing: false, preview, blob: img.file, thumb: img.thumb, width: img.width, height: img.height, size: img.file.size }
              : pg,
          ),
        );
      } catch {
        setPages((p) => p.filter((pg) => pg.key !== key));
        setError(`Couldn’t read “${file.name}”. Try a JPEG or PNG photo.`);
      }
    }
  }

  function remove(key: string) {
    const page = pages.find((p) => p.key === key);
    if (page?.serverId) setRemoved((r) => [...r, page.serverId!]);
    setPages((p) => p.filter((pg) => pg.key !== key));
    onChange();
  }

  function move(index: number, dir: -1 | 1) {
    setPages((p) => {
      const next = [...p];
      const j = index + dir;
      if (j < 0 || j >= next.length) return p;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
    onChange();
  }

  /**
   * Uploads pages not yet on the server to `${uploadUrl}` (POST, one by one, so a bad
   * connection only retries what failed), then saves the order (PUT). Throws on failure.
   */
  async function upload(uploadUrl: string, setBusy: (s: string) => void) {
    const pending = pages.filter((p) => !p.serverId);
    const uploaded = new Map<string, string>();
    for (let i = 0; i < pending.length; i++) {
      const page = pending[i];
      setBusy(pending.length > 1 ? `Uploading ${i + 1} of ${pending.length}…` : "Uploading…");
      const body = new FormData();
      const ext = page.mime === "application/pdf" ? "pdf" : "jpg";
      const name = page.name.replace(/\.[^.]+$/, "") || `page-${i + 1}`;
      body.append("file", page.blob!, `${name}.${ext}`);
      if (page.thumb) body.append("thumb", page.thumb, "thumb.jpg");
      if (page.width) body.append("width", String(page.width));
      if (page.height) body.append("height", String(page.height));

      const up = await fetch(uploadUrl, { method: "POST", body });
      const data = await up.json().catch(() => ({}));
      if (!up.ok) throw new Error(data.error || `Page ${i + 1} failed to upload. Tap Save to retry.`);
      uploaded.set(page.key, data.id);
      setPages((p) => p.map((pg) => (pg.key === page.key ? { ...pg, serverId: data.id } : pg)));
    }
    const order = pages.map((p) => p.serverId ?? uploaded.get(p.key)).filter(Boolean);
    if (order.length > 1) {
      setBusy("Finishing…");
      await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
    }
  }

  return {
    pages,
    removed,
    clearRemoved: () => setRemoved([]),
    error,
    processing: pages.some((p) => p.processing),
    add,
    remove,
    move,
    upload,
  };
}

export type PhotoPagesState = ReturnType<typeof usePhotoPages>;

/** Hidden file inputs + a function to open each. */
export function usePickers(add: (l: FileList | null) => void) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    add(e.target.files);
    e.target.value = "";
  };
  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={onPick} />
      <input ref={pdf} type="file" accept="application/pdf,.pdf" multiple hidden onChange={onPick} />
    </>
  );
  return {
    inputs,
    openCamera: () => camera.current?.click(),
    openGallery: () => gallery.current?.click(),
    openPdf: () => pdf.current?.click(),
  };
}

/** Thumbnails with remove / reorder, and the camera, photos and PDF buttons. */
export function PhotoPagesEditor({
  state, pickers, hint, cameraLabel = "Take a photo", nextLabel = "Take another page",
}: {
  state: PhotoPagesState;
  pickers: ReturnType<typeof usePickers>;
  hint?: string;
  cameraLabel?: string;
  nextLabel?: string;
}) {
  const { pages, remove, move } = state;
  return (
    <>
      {pages.length > 0 && (
        <ol className="mb-4 grid grid-cols-3 gap-3">
          {pages.map((page, i) => (
            <li key={page.key} className="relative">
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border-2 border-line bg-soft">
                {page.processing ? (
                  <div className="flex h-full items-center justify-center text-xs text-mute">Preparing…</div>
                ) : page.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={page.preview} alt={`Page ${i + 1}`} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 p-2 text-center">
                    <PdfIcon size={34} />
                    <span className="line-clamp-2 break-all text-[10px] text-mute">{page.name}</span>
                    <span className="text-[10px] text-mute">{formatBytes(page.size)}</span>
                  </div>
                )}
                <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold text-paper">
                  {i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => remove(page.key)}
                  aria-label={`Remove page ${i + 1}`}
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-paper text-ink shadow"
                >
                  <XIcon size={16} strokeWidth={2.5} />
                </button>
              </div>
              {pages.length > 1 && (
                <div className="mt-1.5 flex justify-between">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move page ${i + 1} earlier`}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-soft disabled:opacity-25">
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label={`Move page ${i + 1} later`}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-soft disabled:opacity-25">
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="grid gap-3">
        <button type="button" onClick={pickers.openCamera} className="btn btn-sun w-full text-lg">
          <CameraIcon /> {pages.length ? nextLabel : cameraLabel}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={pickers.openGallery} className="btn btn-outline">
            <ImageIcon size={20} /> Photos
          </button>
          <button type="button" onClick={pickers.openPdf} className="btn btn-outline">
            <PdfIcon size={20} /> PDF
          </button>
        </div>
        {hint && <p className="field-hint text-center">{hint}</p>}
      </div>
      {pickers.inputs}
    </>
  );
}
