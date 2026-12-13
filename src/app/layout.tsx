import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { PwaRegister } from "@/components/PwaRegister";
import { BASE } from "@/lib/base";

export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s · ${BRAND.short}` },
  description: "Análise facial 3D, simulação ilustrativa, agenda, pacientes e propostas para clínicas de estética.",
  applicationName: BRAND.name,
  appleWebApp: { capable: true, title: BRAND.short, statusBarStyle: "default" },
  icons: {
    icon: [
      { url: `${BASE}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
      { url: `${BASE}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
    ],
    apple: `${BASE}/icons/apple-touch-icon.png`,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f8f5f7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
