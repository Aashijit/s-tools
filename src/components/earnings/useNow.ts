"use client";

import { useSyncExternalStore } from "react";
import type { Now } from "@/lib/earnings-core";

/* The viewer's clock, not the server's: the server may run in another timezone.
   Ticks every 30 s so a session moves from "Later today" to "Running now" to "Not logged yet". */
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000);

/** The current date and minute in the browser; null while rendering on the server. */
export function useNow(): Now | null {
  const minute = useSyncExternalStore(subscribe, minuteNow, () => null);
  if (minute === null) return null;
  const d = new Date(minute * 60_000);
  const date = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return { date, min: d.getHours() * 60 + d.getMinutes() };
}
