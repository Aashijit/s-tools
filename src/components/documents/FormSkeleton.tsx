import { Bar } from "@/components/Skeleton";

export function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Bar className="h-14 w-full" />
      <div className="grid grid-cols-2 gap-3"><Bar className="h-13" /><Bar className="h-13" /></div>
      <Bar className="mt-6 h-13 w-full" />
      <Bar className="h-13 w-full" />
      <Bar className="h-13 w-full" />
    </div>
  );
}
