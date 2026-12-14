// Opens a sample note in Chromium the way Obsidian shows it: Obsidian's real app.css, our built styles,
// the note's reading-view HTML and the real plugin on fake Obsidian. Used by layout tests and shots.

import path from "node:path";
import esbuild from "esbuild";
import { chromium } from "playwright";
import { ROOT, buildFiles, whatsNew } from "../../scripts/build.js";
import { obsidianCss } from "./obsidian-css.js";
import { renderReadingView } from "./render-markdown.js";

export const MANIFEST = { id: "school-notes-plugin", name: "School notes", version: "test" };

let bundled = null;

async function pageScript() {
  bundled ??= esbuild
    .build({
      entryPoints: [path.join(ROOT, "tests/lib/browser-entry.js")],
      bundle: true,
      format: "iife",
      target: "es2022",
      alias: { obsidian: path.join(ROOT, "tests/lib/fakes.js") },
      define: { __WHATS_NEW__: JSON.stringify(whatsNew()) },
      write: false,
      logLevel: "silent",
    })
    .then((r) => r.outputFiles[0].text);
  return bundled;
}

let styles = null;
async function pageStyles() {
  styles ??= Promise.all([obsidianCss(), buildFiles()]).then(([app, built]) => ({ app, plugin: built["styles.css"] }));
  return styles;
}

export function launch() {
  return chromium.launch();
}

/** Without column wrapping the pages pass must push blocks itself; this hides the feature from the page. */
function hideColumnWrap() {
  const supports = CSS.supports.bind(CSS);
  CSS.supports = (...args) => (/column-wrap/.test(args.join(" ")) ? false : supports(...args));
}

/**
 * A page showing one note. Options: title, dark, columns (false = fallback paging), width, height,
 * load (start the plugin), data (the plugin's saved data).
 */
export async function openNote(browser, text, options = {}) {
  const { title = "Note", dark = false, columns = true, width = 1000, height = 900, load = true, data = null } = options;
  const css = await pageStyles();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  // Obsidian's CSS paints nothing if html or body grow past the window: they stay at 100 %.
  const frame = "html, body, .app-container, .workspace-leaf, .workspace-leaf-content, .view-content { height: 100%; margin: 0; }";
  await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>${css.app}</style><style>${css.plugin}</style><style>${frame}</style></head>
    <body class="theme-${dark ? "dark" : "light"} mod-linux show-inline-title"><div class="app-container"><div class="workspace-leaf mod-active">
    <div class="workspace-leaf-content" data-type="markdown"><div class="view-content">${renderReadingView(text, title)}</div></div>
    </div></div></body></html>`);
  if (!columns) await page.evaluate(hideColumnWrap);
  await page.addScriptTag({ content: await pageScript() });
  await page.evaluate(() => document.fonts.ready);
  if (load) await page.evaluate((args) => window.lp.load(args), { manifest: MANIFEST, data, path: `${title}.md` });
  return page;
}

/** A note of `paragraphs` numbered paragraphs under a heading, as long as needed for a test. */
export function longNote(paragraphs, classes = "lined-paper") {
  const body = Array.from({ length: paragraphs }, (_, i) => `Paragraph ${i + 1}. The quick brown fox jumps over the lazy dog, again and again, so the line wraps once or twice in the sheet.`);
  return `---\ncssclasses: [${classes}]\n---\n# A long note\n\n${body.join("\n\n")}\n`;
}
