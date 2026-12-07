// Draws a placeholder arcade tile for every app in the registry:
// public/apps/<id>/tile.webp (640x400). Swap any of them for real art later;
// the arcade only cares that the file exists.
//
//   node scripts/app-tiles.mjs           # missing tiles only
//   node scripts/app-tiles.mjs --force   # redraw all
//
// It reuses the hand-drawn icons from src/components/Icons.tsx (transpiled on the
// fly with the repo's own TypeScript) and sharp, which ships with Next.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import sharp from "sharp";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const force = process.argv.includes("--force");

// app id -> { icon, status }, read from the manifests so nothing is listed twice:
// every src/apps/<folder>/manifest.ts, plus the roadmap list
const tiles = new Map();
const manifests = readdirSync(join(root, "src/apps"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, "src/apps", d.name, "manifest.ts")))
  .map((d) => join(root, "src/apps", d.name, "manifest.ts"));
for (const f of manifests) {
  const src = readFileSync(f, "utf8");
  const id = src.match(/id: "([^"]+)"/)?.[1];
  const icon = src.match(/icon: (\w+)/)?.[1];
  if (id && icon) tiles.set(id, { icon, status: src.match(/status: "(\w+)"/)?.[1] ?? "live" });
}
for (const m of readFileSync(join(root, "src/apps/roadmap.ts"), "utf8").matchAll(/id: "([^"]+)"[^}]*?icon: (\w+)/g)) {
  tiles.set(m[1], { icon: m[2], status: "soon" });
}

const out = ts.transpileModule(readFileSync(join(root, "src/components/Icons.tsx"), "utf8"), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const tmp = mkdtempSync(join(tmpdir(), "tiles-"));
const modPath = join(tmp, "icons.mjs");
writeFileSync(modPath, out.outputText);
// resolve "react/jsx-runtime" from the repo, not the temp dir
const { createRequire } = await import("node:module");
const req = createRequire(join(root, "package.json"));
const jsxPath = pathToFileURL(req.resolve("react/jsx-runtime")).href;
writeFileSync(modPath, out.outputText.replace(/from "react\/jsx-runtime"/g, `from "${jsxPath}"`));
const Icons = await import(pathToFileURL(modPath).href);

function tile(iconName, locked) {
  const icon = renderToStaticMarkup(createElement(Icons[iconName], { size: 16 }));
  const inner = icon.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const ink = "#f2f2f3";
  const traces = [
    "M0 300h120l40-40h120", "M640 90H500l-30 30H360", "M0 120h70l30 30v90", "M640 330H540l-40-40v-60",
    "M210 0v60l30 30h80", "M430 400v-70l-30-30h-60",
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <rect width="640" height="400" fill="#1c1c1f"/>
  <g fill="none" stroke="#2f2f34" stroke-width="2">${traces.map((d) => `<path d="${d}"/>`).join("")}</g>
  <g fill="#2f2f34">${[[160, 260], [360, 120], [100, 240], [500, 230], [320, 90], [340, 300]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join("")}</g>
  <rect x="250" y="130" width="140" height="140" rx="22" fill="#121214" stroke="#38383e" stroke-width="2"/>
  <g transform="translate(272 152) scale(6)" stroke="${ink}" color="${ink}" fill="none">${inner}</g>
  <circle cx="602" cy="38" r="7" fill="${locked ? "#38383e" : "#8cc4e0"}"/>
</svg>`;
}

for (const [id, { icon: iconName, status }] of tiles) {
  if (!Icons[iconName]) throw new Error(`No icon called ${iconName} for ${id}`);
  const file = join(root, "public/apps", id, "tile.webp");
  if (existsSync(file) && !force) continue;
  mkdirSync(dirname(file), { recursive: true });
  await sharp(Buffer.from(tile(iconName, status === "soon"))).webp({ quality: 82 }).toFile(file);
  console.log("drew", file.replace(root + "/", ""));
}
