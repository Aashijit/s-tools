import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "./icons";

export function PageHeader({ title, back, action }: { title: ReactNode; back?: string; action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-5 mb-4 flex min-h-16 items-center gap-2 bg-paper/95 px-5 pt-[env(safe-area-inset-top)] backdrop-blur">
      {back && (
        <Link href={back} className="btn btn-ghost btn-icon -ml-1" aria-label="Back">
          <ChevronLeft />
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate text-2xl font-bold tracking-tight">{title}</h1>
      {action}
    </header>
  );
}
