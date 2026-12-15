"use client";

import { useEffect, useRef, useState } from "react";
import type { DocumentFile } from "@/lib/documents";
import { formatBytes } from "@/lib/format";
import { DownloadIcon, PdfIcon, XIcon } from "@/components/icons";

export function PageGallery({ files }: { files: DocumentFile[] }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<string | null>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!zoom) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null);
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [zoom]);

  if (files.length === 0) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-3xl border-2 border-dashed border-line text-mute">
        No pages attached
      </div>
    );
  }

  const goTo = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div>
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory overflow-x-auto"
      >
        {files.map((f, i) => (
          <div key={f.id} className="w-full shrink-0 snap-center px-5">
            {f.mime_type.startsWith("image/") ? (
              <button type="button" onClick={() => setZoom(`/api/files/${f.id}`)} className="block w-full" aria-label={`Open page ${i + 1} full screen`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${f.id}`}
                  alt={`Page ${i + 1}`}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="max-h-[60dvh] w-full rounded-3xl border-2 border-line bg-soft object-contain"
                />
              </button>
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-line bg-soft p-6 text-center">
                <PdfIcon size={56} />
                <p className="max-w-full truncate font-semibold">{f.original_name ?? "PDF document"}</p>
                <p className="text-sm text-mute">{formatBytes(f.size_bytes)}</p>
                <a href={`/api/files/${f.id}`} target="_blank" rel="noopener" className="btn btn-primary">
                  Open PDF
                </a>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1.5" role="tablist" aria-label="Pages">
          {files.length > 1 &&
            files.map((f, i) => (
              <button
                key={f.id}
                onClick={() => goTo(i)}
                role="tab"
                aria-selected={i === index}
                aria-label={`Page ${i + 1}`}
                className={`h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-ink" : "w-2.5 bg-line"}`}
              />
            ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-mute">Page {index + 1} of {files.length}</span>
          <a href={`/api/files/${files[index]?.id}?download=1`} className="btn btn-ghost btn-icon" aria-label="Download this page">
            <DownloadIcon size={20} />
          </a>
        </div>
      </div>

      {zoom && (
        <div className="fixed inset-0 z-50 flex flex-col bg-ink" role="dialog" aria-modal="true">
          <div className="flex justify-end p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button onClick={() => setZoom(null)} className="btn btn-icon bg-paper text-ink" aria-label="Close">
              <XIcon />
            </button>
          </div>
          <div className="flex-1 overflow-auto [touch-action:pinch-zoom_pan-x_pan-y]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoom} alt="" className="mx-auto min-h-full w-full object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
