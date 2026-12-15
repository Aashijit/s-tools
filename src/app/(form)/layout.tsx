/** Full-screen forms: no bottom nav (they have their own sticky save bar). */
export default function FormLayout({ children }: LayoutProps<"/">) {
  return <main className="mx-auto w-full max-w-xl px-5">{children}</main>;
}
