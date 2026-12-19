import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { APP_TAGLINE } from "@/lib/app-info";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Sunflower Tools", template: "%s · Sunflower Tools" },
  description: APP_TAGLINE,
  appleWebApp: { capable: true, title: "Sunflower", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper text-ink">{children}</body>
    </html>
  );
}
