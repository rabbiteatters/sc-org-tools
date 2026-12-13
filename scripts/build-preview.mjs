#!/usr/bin/env node
/**
 * Builds the static, database-free preview into ./out.
 *
 *   npm run build:preview            # basePath /sc-org-tools (GitHub Pages)
 *   NEXT_PUBLIC_BASE_PATH= npm run build:preview   # serve from site root
 *
 * Uses its own distDir (out) so it never touches a running
 * `next dev` / `next start` that uses .next.
 */
import { spawnSync } from "node:child_process";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = {
  ...process.env,
  NEXT_PUBLIC_PREVIEW: "1",
  NEXT_PUBLIC_BASE_PATH: process.env.NEXT_PUBLIC_BASE_PATH ?? "/sc-org-tools",
  NEXT_TELEMETRY_DISABLED: "1",
};

await rm(path.join(root, "out"), { recursive: true, force: true });

const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const build = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: root,
  env,
  stdio: "inherit",
});
if (build.status !== 0) process.exit(build.status ?? 1);

const out = path.join(root, "out");
await mkdir(out, { recursive: true });
await cp(path.join(root, "preview", "data"), path.join(out, "preview-data"), {
  recursive: true,
});
await writeFile(path.join(out, ".nojekyll"), "");
console.log(
  `Preview ready in ./out (basePath "${env.NEXT_PUBLIC_BASE_PATH}"). Serve it with: npm run preview`,
);
