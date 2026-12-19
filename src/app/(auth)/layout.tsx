import { SectionBadge, SunflowerMark } from "@/components/Logo";
import { APP_SECTION, APP_TAGLINE, APP_VERSION } from "@/lib/app-info";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-10 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="mb-10 flex flex-col items-center text-center">
        <SunflowerMark size={72} />
        <h1 className="mt-5 text-3xl font-bold tracking-tight">
          Sunflower <span className="font-normal">Tools</span>
        </h1>
        <div className="mt-3"><SectionBadge section={APP_SECTION} /></div>
        <p className="mt-3 text-mute">{APP_TAGLINE}</p>
      </div>
      {children}
      <p className="mt-auto pt-10 text-center text-xs text-mute">Version {APP_VERSION}</p>
    </main>
  );
}
