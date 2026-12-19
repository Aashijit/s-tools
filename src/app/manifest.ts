import type { MetadataRoute } from "next";
import { APP_TAGLINE } from "@/lib/app-info";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sunflower Tools",
    short_name: "Sunflower",
    description: APP_TAGLINE,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
