import type { NextConfig } from "next";

/**
 * NEXT_PUBLIC_PREVIEW=1 builds the serverless static preview (GitHub Pages):
 * - `output: "export"` with an optional basePath (NEXT_PUBLIC_BASE_PATH)
 * - only `*.preview.tsx` files are routes, so the DB-backed pages, server
 *   actions callers and API routes are skipped
 * - server actions and the router refresh are swapped for localStorage-backed
 *   versions from src/preview
 * Without the flag nothing below changes.
 */
const preview = process.env.NEXT_PUBLIC_PREVIEW === "1";
const basePath = preview ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "") : "";

const previewConfig: NextConfig = {
  output: "export",
  distDir: "out",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  pageExtensions: ["preview.tsx", "preview.ts"],
};

const nextConfig: NextConfig = {
  // User (and agents) open http://127.0.0.1:3000 — Next 16 blocks
  // cross-origin dev assets/HMR from that host unless allowlisted, which
  // prevents client hydration so ThemeProvider/toggle never run.
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    ...(preview
      ? {
          resolveAlias: {
            "@/app/account-actions": "./src/preview/account-actions.ts",
            "@/app/actions": "./src/preview/actions.ts",
            "@/app/craft-actions": "./src/preview/craft-actions.ts",
            "@/app/rep-actions": "./src/preview/rep-actions.ts",
            "@/app/stock-actions": "./src/preview/stock-actions.ts",
            "@/lib/use-router": "./src/preview/use-router.ts",
          },
        }
      : {}),
  },
  ...(preview ? previewConfig : {}),
};

export default nextConfig;
