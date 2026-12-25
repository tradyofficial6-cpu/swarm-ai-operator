import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "dist");
const publicFiles = ["index.html", "studio.html", "litho-bg.html", "logo.svg"];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of publicFiles) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing static asset: ${src}`);
  }
  fs.copyFileSync(src, path.join(outDir, file));
}

console.log(`Built dist/ with ${publicFiles.length} static files.`);
