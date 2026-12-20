import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const source = await readFile(resolve(root, "apps/public/src/landing/components/IrssplLogoSvg.jsx"), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } });
const exports = {};
new Function("require", "exports", compiled.outputText)(require, exports);
const logo = renderToStaticMarkup(React.createElement(exports.default, { variant: "dark" }));
const emblem = logo.slice(logo.indexOf(">") + 1).split('<line x1="170"')[0];
if (!emblem.includes('cx="136"')) throw new Error("IRSSPL emblem structure changed. Check icon generation.");
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#101012"/><g transform="translate(96 98) scale(2)">' + emblem +
  '</g><text x="256" y="408" text-anchor="middle" fill="#FCF8F5" font-family="Arial,sans-serif" font-size="48" font-weight="900" font-style="italic">IRSSPL</text></svg>';
const icons = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
];
const names = {
  public: ["IRSSPL — Roller Skating League", "IRSSPL"],
  student: ["IRSSPL Student & Parent Portal", "IRSSPL Student"],
  coach: ["IRSSPL Coach Portal", "IRSSPL Coach"],
  admin: ["IRSSPL Admin Portal", "IRSSPL Admin"],
  superadmin: ["IRSSPL Super Admin Portal", "IRSSPL Admin+"],
};
const outputs = Object.entries(names).map(([role, labels]) => ({ path: "apps/" + role + "/public", role, labels }));
outputs.push({ path: "public", role: "public", labels: names.public });
for (const output of outputs) {
  const dir = resolve(root, output.path);
  await mkdir(resolve(dir, "pwa"), { recursive: true });
  for (const icon of icons) await sharp(Buffer.from(svg)).resize(icon.size, icon.size).png().toFile(resolve(dir, "pwa", icon.name));
  await writeFile(resolve(dir, "pwa/icon.svg"), svg);
  for (const file of ["sw.js", "offline.html"]) await copyFile(resolve(root, "packages/ui/pwa", file), resolve(dir, file));
  const manifest = {
    id: "/", name: output.labels[0], short_name: output.labels[1],
    description: "Indian Roller Speed Skating Premier League",
    lang: "en-IN", start_url: "/", scope: "/", display: "standalone", orientation: "any",
    background_color: "#FCF8F5", theme_color: "#101012",
    icons: icons.filter(icon => !icon.name.startsWith("apple")).map(icon => ({
      src: "/pwa/" + icon.name, sizes: icon.size + "x" + icon.size,
      type: "image/png", purpose: icon.name.includes("maskable") ? "maskable" : "any",
    })),
    shortcuts: output.path === "public" ? [{ name: "Open IRSSPL", url: "/" }] : output.role === "public" ? [
      { name: "Member login", url: "/login" },
      { name: "Events and results", url: "/events" },
    ] : [{ name: "Open portal", url: "/" }],
  };
  await writeFile(resolve(dir, "manifest.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");
}
console.log("Generated manifests, offline pages, workers and icons for five Next.js apps and the Vite site.");

