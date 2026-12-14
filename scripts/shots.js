// Renders every sample note in test-vault/ in light and dark, compares with the approved set and lists changes.
// Run by `npm run shots` (exit 1 when anything changed) and `npm run shots:approve` (accept the current set).

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./build.js";
import { launch, openNote } from "../tests/lib/harness.js";

const SHOTS = path.join(ROOT, "tests", "shots");
const dirs = { approved: path.join(SHOTS, "approved"), current: path.join(SHOTS, "current"), diff: path.join(SHOTS, "diff") };
const THEMES = ["light", "dark"];

function sampleNotes() {
  const vault = path.join(ROOT, "test-vault");
  return fs
    .readdirSync(vault, { recursive: true })
    .filter((f) => f.endsWith(".md") && !f.startsWith(".obsidian"))
    .sort();
}

/** Compares two PNGs inside the browser (no image library needed): changed pixel count and a diff image. */
async function compare(page, a, b) {
  return page.evaluate(
    async ([srcA, srcB]) => {
      const load = (src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
      const [ia, ib] = await Promise.all([load(srcA), load(srcB)]);
      const w = Math.max(ia.width, ib.width);
      const h = Math.max(ia.height, ib.height);
      const pixels = (img) => {
        const c = new OffscreenCanvas(w, h);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, w, h).data;
      };
      const pa = pixels(ia);
      const pb = pixels(ib);
      const out = new OffscreenCanvas(w, h);
      const octx = out.getContext("2d");
      const diff = octx.createImageData(w, h);
      let changed = 0;
      for (let i = 0; i < pa.length; i += 4) {
        const differs = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]) + Math.abs(pa[i + 3] - pb[i + 3]) > 24;
        if (differs) changed++;
        diff.data.set(differs ? [255, 0, 0, 255] : [pa[i], pa[i + 1], pa[i + 2], 60], i);
      }
      octx.putImageData(diff, 0, 0);
      const blob = await out.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return { changed, sizeChanged: ia.width !== ib.width || ia.height !== ib.height, diff: btoa(binary) };
    },
    [a, b].map((buf) => `data:image/png;base64,${buf.toString("base64")}`),
  );
}

async function render(browser) {
  fs.rmSync(dirs.current, { recursive: true, force: true });
  const made = [];
  for (const note of sampleNotes()) {
    const text = fs.readFileSync(path.join(ROOT, "test-vault", note), "utf8");
    for (const theme of THEMES) {
      const page = await openNote(browser, text, { title: path.basename(note, ".md"), dark: theme === "dark", width: 900 });
      await page.evaluate(() => window.lp.layoutNow());
      // The reading view scrolls inside the window: make the window as tall as the whole note.
      const height = await page.evaluate(() => document.querySelector(".markdown-preview-view").scrollHeight);
      await page.setViewportSize({ width: 900, height });
      await page.evaluate(() => window.lp.layoutNow());
      const name = `${note.replace(/\.md$/, "")} (${theme}).png`;
      const file = path.join(dirs.current, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await page.locator(".markdown-preview-view").screenshot({ path: file });
      await page.close();
      made.push(name);
    }
  }
  return made;
}

function approve() {
  fs.rmSync(dirs.approved, { recursive: true, force: true });
  fs.cpSync(dirs.current, dirs.approved, { recursive: true });
  console.log(`Approved ${fs.readdirSync(dirs.approved, { recursive: true }).filter((f) => f.endsWith(".png")).length} shots.`);
}

const browser = await launch();
try {
  const made = await render(browser);
  if (process.argv.includes("--approve")) {
    approve();
  } else {
    fs.rmSync(dirs.diff, { recursive: true, force: true });
    const page = await browser.newPage();
    const lines = [];
    for (const name of made) {
      const approvedFile = path.join(dirs.approved, name);
      if (!fs.existsSync(approvedFile)) {
        lines.push(`new      ${name}`);
        continue;
      }
      const result = await compare(page, fs.readFileSync(approvedFile), fs.readFileSync(path.join(dirs.current, name)));
      if (result.changed === 0) continue;
      const diffFile = path.join(dirs.diff, name);
      fs.mkdirSync(path.dirname(diffFile), { recursive: true });
      fs.writeFileSync(diffFile, Buffer.from(result.diff, "base64"));
      lines.push(`changed  ${name}: ${result.changed} pixels${result.sizeChanged ? ", size changed" : ""} (see tests/shots/diff/)`);
    }
    const approvedNames = fs.existsSync(dirs.approved) ? fs.readdirSync(dirs.approved, { recursive: true }).filter((f) => f.endsWith(".png")) : [];
    for (const name of approvedNames) if (!made.includes(name)) lines.push(`missing  ${name}`);
    console.log(`${made.length} shots in tests/shots/current/.`);
    if (lines.length) {
      console.log(`${lines.length} difference(s) from the approved set:\n${lines.join("\n")}\nIf they are right: npm run shots:approve`);
      process.exitCode = 1;
    } else {
      console.log("All shots match the approved set.");
    }
  }
} finally {
  await browser.close();
}
