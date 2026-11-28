import type { NextConfig } from "next";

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
  },
};

export default nextConfig;
