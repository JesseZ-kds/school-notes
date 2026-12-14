// The code inside the test page: the real plugin (src/main.js) on the fake Obsidian API, plus helpers
// that read back where things landed. Bundled by harness.js; reached from tests as window.lp.

import SchoolNotesPlugin from "../../src/main.js";
import { createUndoLog } from "../../src/core/undo.js";
import { fakeApp, Notice } from "./fakes.js";

let plugin = null;
const previewEl = () => document.querySelector(".markdown-preview-view");
const sizerEl = () => document.querySelector(".markdown-preview-sizer");

/** Every line of text and every picture or rule, as { top, bottom, text } from the sizer's top edge. */
function lineBoxes() {
  const sizer = sizerEl();
  const origin = sizer.getBoundingClientRect().top;
  const boxes = [];
  const walker = document.createTreeWalker(sizer, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.height > 0) boxes.push({ top: r.top - origin, bottom: r.bottom - origin, text: node.textContent.trim().slice(0, 30) });
    }
  }
  for (const el of sizer.querySelectorAll("img, hr, table")) {
    const r = el.getBoundingClientRect();
    if (r.height > 0) boxes.push({ top: r.top - origin, bottom: r.bottom - origin, text: `<${el.tagName.toLowerCase()}>` });
  }
  return boxes;
}

window.lp = {
  createUndoLog,
  Notice,

  async load({ manifest, data = null, path }) {
    const app = fakeApp({ readingViewEl: document.querySelector(".markdown-reading-view"), path });
    plugin = new SchoolNotesPlugin(app, manifest);
    plugin.data = data;
    await plugin.onload();
  },

  get plugin() {
    return plugin;
  },

  view() {
    return plugin.core.views.viewFor(previewEl());
  },

  layoutNow() {
    plugin.core.views.layout(this.view());
  },

  /** The serialisable part of the last layout's report. */
  report() {
    const r = this.view().report;
    if (!r) return null;
    const pages = r.pages && { mode: r.pages.mode, geometry: r.pages.geometry, sheets: r.pages.sheets(), blocks: r.pages.blocks() };
    return { pages, timings: r.timings, totalMs: r.totalMs };
  },

  lineBoxes,

  sizerHeight() {
    return sizerEl().getBoundingClientRect().height;
  },

  /** The DOM of the whole page body, to compare before and after. */
  snapshot() {
    return document.body.outerHTML;
  },
};
