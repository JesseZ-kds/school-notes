// Builds main.js (esbuild, CommonJS) and styles.css (feature CSS joined in a fixed order).
// Run by `npm run build`; `--check` fails if a built file is out of date. dev.js and lint.js reuse buildFiles().

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// The order matters: later features build on earlier ones and may override them.
export const CSS_ORDER = ["src/pages/pages.css"];

const EXTERNAL = ["obsidian", "electron", "@codemirror/*", "@lezer/*"];

/** The newest CHANGELOG section: { version, title, notes }. */
export function whatsNew() {
  const text = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
  const match = text.match(/^## (\d+\.\d+\.\d+) (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!match) throw new Error("CHANGELOG.md has no '## X.Y.Z Title' section");
  const notes = match[3].trim().replace(/`/g, "");
  return { version: match[1], title: match[2].trim(), notes };
}

async function bundle() {
  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, "src/main.js")],
    bundle: true,
    format: "cjs",
    platform: "browser",
    target: "es2022",
    external: EXTERNAL,
    define: { __WHATS_NEW__: JSON.stringify(whatsNew()) },
    legalComments: "none",
    write: false,
    logLevel: "silent",
  });
  return result.outputFiles[0].text;
}

function joinCss() {
  return CSS_ORDER.map((file) => `/* ${file} */\n${fs.readFileSync(path.join(ROOT, file), "utf8").trim()}\n`).join("\n");
}

/** Every built file as { relativePath: content }. */
export async function buildFiles() {
  return {
    "main.js": `/* School notes: built from src/ by scripts/build.js. Do not edit. */\n${await bundle()}`,
    "styles.css": `/* School notes: built from src/ by scripts/build.js. Do not edit. */\n\n${joinCss()}`,
  };
}

/** Names of built files that differ from what is on disk. */
export async function staleFiles() {
  const files = await buildFiles();
  return Object.entries(files)
    .filter(([name, content]) => {
      const file = path.join(ROOT, name);
      return !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== content;
    })
    .map(([name]) => name);
}

async function main() {
  if (process.argv.includes("--check")) {
    const stale = await staleFiles();
    if (stale.length) {
      console.error(`Out of date: ${stale.join(", ")}. Run npm run build.`);
      process.exit(1);
    }
    console.log("Built files are up to date.");
    return;
  }
  for (const [name, content] of Object.entries(await buildFiles())) {
    fs.writeFileSync(path.join(ROOT, name), content);
  }
  console.log("Built main.js and styles.css.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
