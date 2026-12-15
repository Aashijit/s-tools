"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { FileIcon, HomeIcon, PlusIcon, SearchIcon, UserIcon } from "./icons";

const items = [
  { href: "/", label: "Home", Icon: HomeIcon, match: (p: string) => p === "/" },
  { href: "/documents", label: "Documents", Icon: FileIcon, match: (p: string) => p.startsWith("/documents") && !p.endsWith("/new") },
  { href: "/documents/new", label: "Add", Icon: PlusIcon, primary: true, match: (p: string) => p === "/documents/new" },
  { href: "/documents?focus=search", label: "Search", Icon: SearchIcon, match: () => false },
  { href: "/account", label: "Account", Icon: UserIcon, match: (p: string) => p.startsWith("/account") },
];

export function BottomNav() {
  // The pathname is request data: render the bar without highlight first, then stream it in.
  return (
    <Suspense fallback={<NavBar pathname={null} />}>
      <ActiveNavBar />
    </Suspense>
  );
}

function ActiveNavBar() {
  return <NavBar pathname={usePathname()} />;
}

function NavBar({ pathname }: { pathname: string | null }) {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-paper/95 backdrop-blur" aria-label="Main">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {items.map(({ href, label, Icon, primary, match }) => {
          const active = pathname !== null && match(pathname);
          return (
            <li key={label}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold"
              >
                {primary ? (
                  <span className="-mt-1 flex h-11 w-11 items-center justify-center rounded-full bg-sun text-ink shadow-[0_2px_0_#0a0a0a]">
                    <Icon size={24} strokeWidth={2.5} />
                  </span>
                ) : (
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full transition ${active ? "bg-ink text-paper" : "text-ink"}`}>
                    <Icon size={22} />
                  </span>
                )}
                <span className={active || primary ? "text-ink" : "text-mute"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
