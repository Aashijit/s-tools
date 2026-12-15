import Link from "next/link";
import { SunflowerMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <SunflowerMark size={56} />
      <h1 className="mt-5 text-2xl font-bold">Not found</h1>
      <p className="mt-1 text-mute">This page doesn’t exist, or it was deleted.</p>
      <Link href="/" className="btn btn-primary mt-6 w-full">Go home</Link>
    </main>
  );
}
