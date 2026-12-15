import { docStatus } from "@/lib/format";

const styles = {
  expired: "bg-ink text-paper",
  expiring: "bg-sun text-ink",
  valid: "border-2 border-line text-ink",
  pending: "border-2 border-dashed border-mute text-mute",
  none: "bg-soft text-mute",
} as const;

export function StatusBadge({
  doc,
  large,
}: {
  doc: { expiry_date: string | null; valid_from: string | null; remind_days: number };
  large?: boolean;
}) {
  const s = docStatus(doc);
  if (s.status === "none" && !large) return null;
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold ${styles[s.status]} ${
        large ? "px-4 py-2 text-sm" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      {s.status === "expired" && "● "}
      {s.label}
    </span>
  );
}
