// The A4 pages feature: page settings, and the layout pass that puts a lined-paper note on whole sheets.
// Registered by main.js; the pass runs inside the core pipeline for every lined-paper reading view.

import { px } from "../core/measure.js";
import { bodyTop, pageGeometry, planPages, sheetAt } from "./geometry.logic.js";

const PAGE_SETTINGS = [
  {
    key: "linesPerPage",
    section: "Page",
    name: "Lines per page",
    desc: "Lines on one A4 sheet, header and footer included. More lines make each line smaller.",
    default: 31,
    min: 20,
    max: 45,
    step: 1,
    cssVar: "--lp-lines-per-page",
  },
  {
    key: "headerRows",
    section: "Page",
    name: "Header lines",
    desc: "Lines at the top of every sheet kept for the title bar.",
    default: 3,
    min: 1,
    max: 6,
    step: 1,
    cssVar: "--lp-header-rows",
  },
  {
    key: "footerRows",
    section: "Page",
    name: "Footer lines",
    desc: "Lines at the bottom of every sheet kept empty.",
    default: 1,
    min: 0,
    max: 4,
    step: 1,
    cssVar: "--lp-footer-rows",
  },
];

// Obsidian only keeps the sections near the screen on the page. Paging needs all of them, so a
// lined-paper view asks its renderer for a range larger than any note (an internal field, checked first).
const RENDER_EVERYTHING_PX = 1e7;

export function supportsColumnWrap() {
  return globalThis.CSS?.supports?.("column-wrap", "wrap") === true;
}

function geometryFor(view, settings) {
  return pageGeometry({
    pageHeight: px(view.sizerEl, "--lp-page-height"),
    deskGap: px(view.sizerEl, "--lp-desk-gap"),
    linesPerPage: settings.get("linesPerPage"),
    headerRows: settings.get("headerRows"),
    footerRows: settings.get("footerRows"),
  });
}

/** Every block on the page, measured from the top of the first sheet (the sizer's top edge). */
function measureBlocks(sizerEl) {
  const origin = sizerEl.getBoundingClientRect().top;
  return [...sizerEl.children].map((el) => {
    const rect = el.getBoundingClientRect();
    return { el, top: rect.top - origin, height: rect.height, paddingTop: Number.parseFloat(getComputedStyle(el).paddingTop) || 0 };
  });
}

function renderWholeNote(view, undo) {
  const renderer = view.renderer;
  if (!renderer || typeof renderer.renderExtraMinPx !== "number") return;
  undo.setProp(renderer, "renderExtraMinPx", RENDER_EVERYTHING_PX);
  const sections = Array.isArray(renderer.sections) ? renderer.sections : [];
  const missing = sections.some((s) => s.shown !== false && s.el && s.el.parentNode !== view.sizerEl);
  if (missing) renderer.queueRender?.();
}

/** For the layout report: which sheet each block landed on, and how far below its body top. */
function describeBlocks(sizerEl, g) {
  return measureBlocks(sizerEl)
    .filter((b) => b.height > 0.5)
    .map(({ el, top, height }) => {
      const contentTop = top + (Number.parseFloat(el.style.paddingTop) || 0);
      const sheet = sheetAt(contentTop, g);
      return {
        sheet: sheet + 1,
        top: Math.round((contentTop - bodyTop(sheet, g)) * 10) / 10,
        height: Math.round(height * 10) / 10,
        kind: [...el.classList].join(".") || el.tagName.toLowerCase(),
        text: el.textContent.trim().slice(0, 40),
      };
    });
}

function sheetsInColumns(sizerEl, g) {
  return Math.max(1, Math.round((sizerEl.getBoundingClientRect().height + g.deskGap) / g.pitch));
}

const pagesPass = {
  name: "pages",
  order: 100,
  run(view, { undo, settings, report }) {
    const { sizerEl } = view;
    // Measure: the paper class is on, every push from the last run has been undone.
    const g = geometryFor(view, settings);
    const columns = supportsColumnWrap();
    const blocks = columns ? [] : measureBlocks(sizerEl);
    const plan = columns ? null : planPages(blocks, g);

    // Write.
    renderWholeNote(view, undo);
    if (columns) {
      undo.addClass(sizerEl, "lp-columns");
    } else {
      plan.pushes.forEach((push, i) => {
        if (push > 0) undo.setStyle(blocks[i].el, "padding-top", `${blocks[i].paddingTop + push}px`);
      });
      undo.setStyle(sizerEl, "--lp-sheets", String(plan.sheets));
    }

    report.pages = {
      mode: columns ? "columns" : "pushed blocks",
      geometry: g,
      sheets: () => (columns ? sheetsInColumns(sizerEl, g) : plan.sheets),
      blocks: () => describeBlocks(sizerEl, g),
    };
  },
};

export function register(plugin, core) {
  core.registry.registerSettings(PAGE_SETTINGS);
  core.registry.registerPass(pagesPass);
}
