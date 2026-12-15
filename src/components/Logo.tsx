/** A minimal sunflower mark: sunflower petals around a dark seed centre. */
export function SunflowerMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g transform="translate(32 32)">
        {petals.map((deg) => (
          <ellipse key={deg} cx="0" cy="-19" rx="6.2" ry="12" fill="#FFC20E" transform={`rotate(${deg})`} />
        ))}
        <circle r="12.5" fill="#0A0A0A" />
        <circle r="12.5" fill="none" stroke="#3B2A1A" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function Wordmark({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SunflowerMark size={size} />
      <span className="text-lg font-bold tracking-tight">
        Sunflower <span className="font-normal">Tools</span>
      </span>
    </span>
  );
}
