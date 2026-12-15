import { SunflowerMark } from "@/components/Logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-10 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="mb-10 flex flex-col items-center text-center">
        <SunflowerMark size={72} />
        <h1 className="mt-5 text-3xl font-bold tracking-tight">
          Sunflower <span className="font-normal">Tools</span>
        </h1>
        <p className="mt-1.5 text-mute">Your everyday tools, in one place.</p>
      </div>
      {children}
    </main>
  );
}
