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
import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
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

/**
 * The static export writes segment prefetch payloads as `__next.x/__PAGE__.txt`,
 * but the client asks for `__next.x.__PAGE__.txt`. Mirror them under the
 * requested names so prefetches stop 404ing.
 */
async function mirrorSegmentPayloads(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("__next.")) {
      for (const child of await readdir(full, { withFileTypes: true })) {
        if (child.isFile()) await cp(path.join(full, child.name), `${full}.${child.name}`);
      }
    } else {
      await mirrorSegmentPayloads(full);
    }
  }
}
await mirrorSegmentPayloads(out);
console.log(
  `Preview ready in ./out (basePath "${env.NEXT_PUBLIC_BASE_PATH}"). Serve it with: npm run preview`,
);
