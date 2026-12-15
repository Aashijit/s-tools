import { BottomNav } from "@/components/BottomNav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto w-full max-w-xl px-5 pb-32">{children}</main>
      <BottomNav />
    </>
  );
}
