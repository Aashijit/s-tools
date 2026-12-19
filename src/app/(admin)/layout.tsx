export default function AdminLayout({ children }: LayoutProps<"/">) {
  return <main className="mx-auto w-full max-w-3xl px-5 pb-16">{children}</main>;
}
