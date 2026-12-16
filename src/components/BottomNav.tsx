"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import {
  CalendarIcon, FileIcon, HomeIcon, ListIcon, PatientsIcon, PlusIcon, SearchIcon, UserIcon, WalletIcon,
} from "./icons";

type Item = { href: string; label: string; Icon: typeof HomeIcon; primary?: boolean; match: (p: string) => boolean };

const home: Item = { href: "/", label: "Home", Icon: HomeIcon, match: (p) => p === "/" };
const account: Item = { href: "/account", label: "Account", Icon: UserIcon, match: (p) => p.startsWith("/account") };

const documentItems: Item[] = [
  home,
  { href: "/documents", label: "Documents", Icon: FileIcon, match: (p) => p.startsWith("/documents") && !p.endsWith("/new") },
  { href: "/documents/new", label: "Add", Icon: PlusIcon, primary: true, match: (p) => p === "/documents/new" },
  { href: "/documents?focus=search", label: "Search", Icon: SearchIcon, match: () => false },
  account,
];

const earningsItems: Item[] = [
  home,
  { href: "/earnings", label: "Earnings", Icon: WalletIcon, match: (p) => p === "/earnings" },
  { href: "/earnings/engagements/new", label: "Add", Icon: PlusIcon, primary: true, match: (p) => p === "/earnings/engagements/new" },
  { href: "/earnings/calendar", label: "Calendar", Icon: CalendarIcon, match: (p) => p.startsWith("/earnings/calendar") },
  { href: "/earnings/engagements", label: "Plans", Icon: ListIcon, match: (p) => p === "/earnings/engagements" },
];

const patientItems: Item[] = [
  home,
  { href: "/patients", label: "Patients", Icon: PatientsIcon, match: (p) => p.startsWith("/patients") },
  { href: "/patients/log", label: "Log", Icon: PlusIcon, primary: true, match: (p) => p === "/patients/log" },
  { href: "/patients?focus=search", label: "Search", Icon: SearchIcon, match: () => false },
  account,
];

/** The bar follows the tool you're in; Home and Account show the Documents bar. */
const itemsFor = (p: string | null) =>
  p?.startsWith("/earnings") ? earningsItems : p?.startsWith("/patients") ? patientItems : documentItems;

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
        {itemsFor(pathname).map(({ href, label, Icon, primary, match }) => {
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
