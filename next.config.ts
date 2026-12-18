import { execSync } from "node:child_process";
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
/** Live beta uses NEXT_PUBLIC_BASE_PATH=/beta; preview may use /sc-org-tools. */
const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim();
const basePath =
  rawBasePath && rawBasePath !== "/"
    ? rawBasePath.startsWith("/")
      ? rawBasePath.replace(/\/$/, "")
      : `/${rawBasePath.replace(/\/$/, "")}`
    : "";

/** Short tip SHA stamped into the footer / beta banner at build time. */
function resolveBuildSha(): string {
  const fromEnv = (
    process.env.NEXT_PUBLIC_BUILD_SHA ??
    process.env.GITHUB_SHA ??
    ""
  ).trim();
  if (fromEnv) return fromEnv.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .slice(0, 7);
  } catch {
    return "unknown";
  }
}

const buildSha = resolveBuildSha();
process.env.NEXT_PUBLIC_BUILD_SHA = buildSha;

const previewConfig: NextConfig = {
  output: "export",
  distDir: "out",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  pageExtensions: ["preview.tsx", "preview.ts"],
};

const liveRedirects = [
  { source: "/preview", destination: "/mine", permanent: false },
  { source: "/preview/storage", destination: "/storage", permanent: false },
  { source: "/preview/craft", destination: "/craft", permanent: false },
  { source: "/preview/catalog", destination: "/catalog", permanent: false },
  { source: "/preview/rep", destination: "/rep", permanent: false },
  { source: "/account", destination: "/profile", permanent: false },
];

const nextConfig: NextConfig = {
  // User (and agents) open http://127.0.0.1:3000 — Next 16 blocks
  // cross-origin dev assets/HMR from that host unless allowlisted, which
  // prevents client hydration so ThemeProvider/toggle never run.
  allowedDevOrigins: ["127.0.0.1"],
  env: {
    NEXT_PUBLIC_BUILD_SHA: buildSha,
  },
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
  ...(preview
    ? previewConfig
    : {
        ...(basePath ? { basePath } : {}),
        async redirects() {
          return liveRedirects;
        },
      }),
};

export default nextConfig;
