import type { NextConfig } from "next";

// Exportação estática: o app inteiro roda no navegador (dados ficam no aparelho,
// via IndexedDB). Funciona na Vercel, Netlify, GitHub Pages ou qualquer host estático.
const nextConfig: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
