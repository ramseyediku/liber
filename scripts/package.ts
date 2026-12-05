#!/usr/bin/env node
// Builds the store upload: a release build (minified, no source maps), then
// a zip of only what the extension loads at runtime — the manifest, the
// bundled scripts in dist/, the pages, styles and assets under src/, and the
// two vendor files pages load directly. TypeScript sources, tests, docs, the
// website and the Supabase functions stay out. Writes
// release/liber-<version>.zip (release/ is gitignored).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const RUNTIME_EXTENSIONS = new Set([".html", ".css", ".svg", ".png", ".ico", ".ttf", ".woff2", ".mp3", ".webmanifest"]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const ext = (path: string) => path.slice(path.lastIndexOf("."));

rmSync("dist", { recursive: true, force: true }); // no stale bundles or maps
execFileSync("node", ["scripts/build.ts", "--release"], { stdio: "inherit" });

const files = [
  "manifest.json",
  "LICENSE",
  "vendor/browser-polyfill.js",
  "vendor/driver.css",
  ...walk("dist").filter((f) => f.endsWith(".js")),
  ...walk("src").filter((f) => RUNTIME_EXTENSIONS.has(ext(f))),
];
const missing = files.filter((f) => !existsSync(f));
if (missing.length) throw new Error(`missing from the package: ${missing.join(", ")}`);

const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
mkdirSync("release", { recursive: true });
const out = `release/liber-${version}.zip`;
rmSync(out, { force: true });
execFileSync("zip", ["-q", "-X", out, ...files], { stdio: "inherit" });

const kb = Math.round(statSync(out).size / 1024);
console.log(`Packaged ${files.length} files into ${out} (${kb} KB).`);
console.log("Run `npm run build` afterwards to get source maps back for development.");
