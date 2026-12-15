export function Bar({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-soft ${className}`} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card flex gap-4 p-3">
          <Bar className="h-20 w-16 shrink-0" />
          <div className="flex-1 space-y-2 py-1">
            <Bar className="h-4 w-3/4" />
            <Bar className="h-3 w-1/2" />
            <Bar className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
