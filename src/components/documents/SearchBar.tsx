"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SearchIcon, XIcon } from "@/components/icons";

const DEFAULT_PLACEHOLDER = "Search name, tag, number…";

export function SearchBar({ placeholder = DEFAULT_PLACEHOLDER, label = "Search documents" }: { placeholder?: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (params.get("focus") === "search") inputRef.current?.focus();
  }, [params]);

  function push(q: string) {
    const next = new URLSearchParams(params);
    next.delete("focus");
    next.delete("page");
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  function onChange(q: string) {
    setValue(q);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push(q), 300);
  }

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        push(value);
        inputRef.current?.blur();
      }}
      className="relative"
    >
      <SearchIcon className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 ${pending ? "animate-pulse text-sun-deep" : "text-mute"}`} />
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="input pl-12 pr-12 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full hover:bg-soft"
        >
          <XIcon size={20} />
        </button>
      )}
    </form>
  );
}

export function SearchBarFallback({ placeholder = DEFAULT_PLACEHOLDER }: { placeholder?: string }) {
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" />
      <input disabled placeholder={placeholder} className="input pl-12" />
    </div>
  );
}
