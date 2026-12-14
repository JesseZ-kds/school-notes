// Rebuilds on every save and installs the plugin into test-vault/ (and $OBSIDIAN_VAULT if set).
// Run by `npm run dev`; the .hotreload marker makes the Hot Reload plugin reload it in Obsidian.

import fs from "node:fs";
import path from "node:path";
import { ROOT, buildFiles } from "./build.js";

const PLUGIN_ID = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8")).id;
const vaults = [path.join(ROOT, "test-vault"), process.env.OBSIDIAN_VAULT].filter(Boolean);

function install(files) {
  for (const vault of vaults) {
    const dir = path.join(vault, ".obsidian", "plugins", PLUGIN_ID);
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
    fs.copyFileSync(path.join(ROOT, "manifest.json"), path.join(dir, "manifest.json"));
    fs.writeFileSync(path.join(dir, ".hotreload"), "");
  }
}

async function rebuild() {
  const started = Date.now();
  try {
    const files = await buildFiles();
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(ROOT, name), content);
    install(files);
    console.log(`Built and installed in ${Date.now() - started} ms -> ${vaults.join(", ")}`);
  } catch (err) {
    console.error(`Build failed: ${err.message}`);
  }
}

let timer = null;
const onChange = () => {
  clearTimeout(timer);
  timer = setTimeout(rebuild, 150);
};

await rebuild();
fs.watch(path.join(ROOT, "src"), { recursive: true }, onChange);
fs.watch(path.join(ROOT, "CHANGELOG.md"), onChange);
fs.watch(path.join(ROOT, "manifest.json"), onChange);
console.log("Watching src/ for changes. Ctrl+C to stop.");
