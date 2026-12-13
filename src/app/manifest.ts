import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";
import { BASE } from "@/lib/base";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name,
    short_name: BRAND.short,
    description: BRAND.tagline,
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8f5f7",
    theme_color: "#f8f5f7",
    lang: "pt-BR",
    categories: ["medical", "business", "productivity"],
    icons: [
      { src: `${BASE}/icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BASE}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BASE}/icons/maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nova análise", url: `${BASE}/analise/`, icons: [{ src: `${BASE}/icons/icon-192.png`, sizes: "192x192" }] },
      { name: "Agenda", url: `${BASE}/agenda/`, icons: [{ src: `${BASE}/icons/icon-192.png`, sizes: "192x192" }] },
    ],
  };
}
