/* School notes: built from src/ by scripts/build.js. Do not edit. */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.js
var main_exports = {};
__export(main_exports, {
  default: () => SchoolNotesPlugin
});
module.exports = __toCommonJS(main_exports);

// <define:__WHATS_NEW__>
var define_WHATS_NEW_default = { version: "0.1.0", title: "Project setup and A4 pages", notes: "- A note with cssclasses: [lined-paper] shows in reading view as A4 sheets on a desk.\n- A long note continues on the next sheet; nothing runs into the footer of a sheet.\n- Remove the class and the note looks exactly as before." };

// src/main.js
var import_obsidian3 = require("obsidian");

// src/core/pipeline.js
function createPipeline({ registry, settings, log = console.error, now = () => performance.now() }) {
  const failed = /* @__PURE__ */ new Set();
  function clear(view) {
    view.undo.revertAll();
    view.report = null;
  }
  function run(view) {
    const start = now();
    clear(view);
    const ctx = { undo: view.undo, settings, report: {} };
    const timings = [];
    for (const pass of registry.passes) {
      const t0 = now();
      try {
        pass.run(view, ctx);
      } catch (err) {
        if (!failed.has(pass.name)) {
          failed.add(pass.name);
          log(`[School notes] layout pass "${pass.name}" failed; the other passes still run.`, err);
        }
      }
      timings.push({ pass: pass.name, ms: now() - t0 });
    }
    view.report = { ...ctx.report, timings, totalMs: now() - start };
  }
  return { run, clear };
}

// src/core/registry.js
function createRegistry() {
  const passes = [];
  const settings = [];
  return {
    /** A layout pass: { name, order, run(view, ctx) }. Passes run in ascending order. */
    registerPass(pass) {
      if (passes.some((p) => p.name === pass.name)) throw new Error(`Pass "${pass.name}" registered twice`);
      passes.push(pass);
      passes.sort((a, b) => a.order - b.order);
    },
    /** Settings schema entries: { key, name, desc, section, default, min, max, step, cssVar }. */
    registerSettings(entries) {
      for (const entry of entries) {
        if (settings.some((s) => s.key === entry.key)) throw new Error(`Setting "${entry.key}" registered twice`);
        settings.push(entry);
      }
    },
    get passes() {
      return passes;
    },
    get settings() {
      return settings;
    }
  };
}

// src/core/report.js
var import_obsidian = require("obsidian");

// src/core/undo.js
function attributeGuard(el, name) {
  const had = el.hasAttribute(name);
  return () => {
    if (!had && el.getAttribute(name) === "") el.removeAttribute(name);
  };
}
function createUndoLog() {
  const reverts = [];
  return {
    get size() {
      return reverts.length;
    },
    addClass(el, cls) {
      if (el.classList.contains(cls)) return;
      const guard = attributeGuard(el, "class");
      el.classList.add(cls);
      reverts.push(() => {
        el.classList.remove(cls);
        guard();
      });
    },
    setStyle(el, prop, value) {
      const old = el.style.getPropertyValue(prop);
      const priority = el.style.getPropertyPriority(prop);
      const guard = attributeGuard(el, "style");
      el.style.setProperty(prop, value);
      reverts.push(() => {
        if (old) el.style.setProperty(prop, old, priority);
        else el.style.removeProperty(prop);
        guard();
      });
    },
    insert(el, parent, before = null) {
      parent.insertBefore(el, before);
      reverts.push(() => el.remove());
    },
    setText(node, text) {
      const old = node.textContent;
      node.textContent = text;
      reverts.push(() => {
        node.textContent = old;
      });
    },
    /** For a plain object property, such as a setting on Obsidian's renderer. */
    setProp(obj, key, value) {
      const had = Object.prototype.hasOwnProperty.call(obj, key);
      const old = obj[key];
      obj[key] = value;
      reverts.push(() => {
        if (had) obj[key] = old;
        else delete obj[key];
      });
    },
    revertAll() {
      while (reverts.length) reverts.pop()();
    }
  };
}

// src/core/views.js
var PAPER_CLASS = "lined-paper";
function readingViewParts(markdownView) {
  const mode = markdownView?.previewMode;
  const previewEl = mode?.containerEl?.querySelector(":scope > .markdown-preview-view");
  const sizerEl = previewEl?.querySelector(":scope > .markdown-preview-sizer");
  if (!previewEl || !sizerEl) return null;
  return { previewEl, sizerEl, renderer: mode.renderer ?? null };
}
function createViews({ pipeline, scheduler }) {
  const byPreview = /* @__PURE__ */ new WeakMap();
  const attached = /* @__PURE__ */ new Set();
  const isPaper = (view) => view.previewEl.classList.contains(PAPER_CLASS);
  const isShown = (view) => view.previewEl.isConnected && view.previewEl.offsetParent !== null;
  function layout(view) {
    if (!view.previewEl.isConnected) return;
    view.wasPaper = isPaper(view);
    if (!view.wasPaper) pipeline.clear(view);
    else if (isShown(view)) pipeline.run(view);
    view.observer.takeRecords();
  }
  function schedule(view) {
    scheduler.request(view, () => layout(view));
  }
  function attach({ previewEl, sizerEl, renderer = null }) {
    const known = byPreview.get(previewEl);
    if (known) return known;
    const view = { previewEl, sizerEl, renderer, undo: createUndoLog(), report: null, wasPaper: false };
    view.observer = new MutationObserver((records) => {
      const rendered = records.some((r) => r.type === "childList");
      if (rendered || isPaper(view) !== view.wasPaper) schedule(view);
    });
    view.observer.observe(sizerEl, { childList: true });
    view.observer.observe(previewEl, { attributes: true, attributeFilter: ["class"] });
    view.resizeObserver = new ResizeObserver(() => schedule(view));
    view.resizeObserver.observe(previewEl);
    view.onScroll = () => scheduler.noteScroll(view);
    view.onLoad = () => schedule(view);
    previewEl.addEventListener("scroll", view.onScroll, { passive: true });
    sizerEl.addEventListener("load", view.onLoad, true);
    byPreview.set(previewEl, view);
    attached.add(view);
    schedule(view);
    return view;
  }
  function detach(view) {
    scheduler.cancel(view);
    view.observer.disconnect();
    view.resizeObserver.disconnect();
    view.previewEl.removeEventListener("scroll", view.onScroll);
    view.sizerEl.removeEventListener("load", view.onLoad, true);
    pipeline.clear(view);
    byPreview.delete(view.previewEl);
    attached.delete(view);
  }
  return {
    attach,
    layout,
    /** Attaches every reading view in the list and forgets views that were closed. */
    scan(partsList) {
      for (const view of [...attached]) if (!view.previewEl.isConnected) detach(view);
      for (const parts of partsList) if (parts) attach(parts);
    },
    /** Lays out every view again, after the settings or the fonts changed. */
    layoutAll() {
      for (const view of attached) schedule(view);
    },
    viewFor(previewEl) {
      return byPreview.get(previewEl) ?? null;
    },
    detachAll() {
      for (const view of [...attached]) detach(view);
    }
  };
}

// src/core/report.js
function formatDebugInfo(info) {
  return [
    "School notes debug info",
    `Plugin: ${info.pluginVersion}`,
    `Obsidian: ${info.obsidianVersion}`,
    `Browser: ${info.browser}`,
    `Theme: ${info.theme} (${info.dark ? "dark" : "light"})`,
    `CSS column wrapping: ${info.columnWrap ? "yes" : "no"}`,
    `Note: ${info.notePath ?? "(no note open)"}`,
    `Note classes: ${info.noteClasses ?? "-"}`,
    `Settings: ${JSON.stringify(info.settings)}`
  ].join("\n");
}
var round = (n) => Math.round(n * 100) / 100;
function formatLayoutReport(notePath, report) {
  if (!report) return `School notes layout report
Note: ${notePath}
No layout: not a lined-paper note, or not in reading view.`;
  const lines = ["School notes layout report", `Note: ${notePath}`];
  const pages = report.pages;
  if (pages) {
    const g = pages.geometry;
    lines.push(
      `Paging: ${pages.mode}, ${pages.sheets()} sheet(s)`,
      `Sheet: row ${round(g.row)} px, ${g.headerRows} header + ${g.bodyRows} body + ${g.footerRows} footer rows, desk gap ${round(g.deskGap)} px`
    );
  }
  lines.push(`Timings: ${report.timings.map((t) => `${t.pass} ${round(t.ms)} ms`).join(", ")}; total ${round(report.totalMs)} ms`);
  if (pages) {
    lines.push("Blocks (sheet, px below the body top, height, kind, text):");
    for (const b of pages.blocks()) lines.push(`  ${b.sheet}	${b.top}	${b.height}	${b.kind}	${b.text}`);
  }
  return lines.join("\n");
}
async function copy(text) {
  await navigator.clipboard.writeText(text);
  new import_obsidian.Notice("School notes: copied to the clipboard.");
}
function activeNote(plugin, core) {
  const markdownView = plugin.app.workspace.getActiveViewOfType(import_obsidian.MarkdownView);
  const parts = readingViewParts(markdownView);
  return {
    path: markdownView?.file?.path ?? null,
    previewEl: parts?.previewEl ?? null,
    view: parts ? core.views.viewFor(parts.previewEl) : null
  };
}
function registerReportCommands(plugin, core, { columnWrap }) {
  plugin.addCommand({
    id: "paper-copy-debug-info",
    name: "Paper: copy debug info",
    callback: () => {
      const note = activeNote(plugin, core);
      const browser = navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] ?? navigator.userAgent;
      return copy(
        formatDebugInfo({
          pluginVersion: plugin.manifest.version,
          obsidianVersion: import_obsidian.apiVersion,
          browser,
          theme: plugin.app.vault.getConfig?.("cssTheme") || "default",
          dark: document.body.classList.contains("theme-dark"),
          columnWrap: columnWrap(),
          notePath: note.path,
          noteClasses: note.previewEl?.className,
          settings: core.settings.all()
        })
      );
    }
  });
  plugin.addCommand({
    id: "paper-layout-report",
    name: "Paper: layout report",
    callback: () => {
      const note = activeNote(plugin, core);
      return copy(formatLayoutReport(note.path ?? "(no note open)", note.view?.report ?? null));
    }
  });
}

// src/core/scheduler.js
function createScheduler({
  delay = 100,
  scrollQuiet = 150,
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id)
} = {}) {
  const pending = /* @__PURE__ */ new Map();
  const lastScroll = /* @__PURE__ */ new Map();
  function arm(key, ms) {
    const job = pending.get(key);
    if (job.timer !== null) clearTimer(job.timer);
    job.timer = setTimer(() => fire(key), ms);
  }
  function fire(key) {
    const job = pending.get(key);
    if (!job) return;
    const sinceScroll = now() - (lastScroll.get(key) ?? -Infinity);
    if (sinceScroll < scrollQuiet) {
      arm(key, scrollQuiet - sinceScroll);
      return;
    }
    pending.delete(key);
    job.fn();
  }
  return {
    /** Runs fn after `delay` ms of quiet; a newer request for the same key replaces it. */
    request(key, fn, ms = delay) {
      const job = pending.get(key) ?? { fn, timer: null };
      job.fn = fn;
      pending.set(key, job);
      arm(key, ms);
    },
    noteScroll(key) {
      lastScroll.set(key, now());
    },
    cancel(key) {
      const job = pending.get(key);
      if (job && job.timer !== null) clearTimer(job.timer);
      pending.delete(key);
    },
    cancelAll() {
      for (const key of [...pending.keys()]) this.cancel(key);
    },
    get size() {
      return pending.size;
    }
  };
}

// src/core/settings.js
function normaliseValue(entry, value) {
  if (typeof entry.default === "number") {
    const n = typeof value === "number" ? value : Number.NaN;
    if (!Number.isFinite(n)) return entry.default;
    const stepped = entry.step ? Math.round(n / entry.step) * entry.step : n;
    return Math.min(entry.max ?? Infinity, Math.max(entry.min ?? -Infinity, stepped));
  }
  return typeof value === typeof entry.default ? value : entry.default;
}
function settingsFromData(entries, saved = {}) {
  const values = {};
  for (const entry of entries) values[entry.key] = normaliseValue(entry, saved[entry.key]);
  return values;
}
function createSettings({ registry, loadData, saveData, target }) {
  let values = {};
  let state = {};
  const listeners = [];
  function entry(key) {
    const found = registry.settings.find((e) => e.key === key);
    if (!found) throw new Error(`Unknown setting "${key}"`);
    return found;
  }
  function apply() {
    for (const e of registry.settings) {
      if (e.cssVar) target.style.setProperty(e.cssVar, String(values[e.key]));
    }
  }
  async function save() {
    await saveData({ settings: values, state });
  }
  return {
    async load() {
      const data = await loadData() ?? {};
      values = settingsFromData(registry.settings, data.settings);
      state = data.state ?? {};
      apply();
    },
    save,
    get(key) {
      entry(key);
      return values[key];
    },
    async set(key, value) {
      values[key] = normaliseValue(entry(key), value);
      apply();
      for (const fn of listeners) fn(key);
      await save();
    },
    /** Everything as a plain object, for the debug report. */
    all() {
      return { ...values };
    },
    /** Small bits of plugin state that are not settings (the last version seen, ...). */
    state() {
      return state;
    },
    onChange(fn) {
      listeners.push(fn);
    },
    /** Removes the CSS variables again, so an unloaded plugin leaves no trace. */
    clear() {
      for (const e of registry.settings) {
        if (e.cssVar) target.style.removeProperty(e.cssVar);
      }
      if (target.getAttribute("style") === "") target.removeAttribute("style");
    }
  };
}

// src/core/whats-new.js
var import_obsidian2 = require("obsidian");
var WHATS_NEW = define_WHATS_NEW_default;
function whatsNewMessage(lastVersion, whatsNew) {
  if (!lastVersion || lastVersion === whatsNew.version) return null;
  return `School notes ${whatsNew.version}: ${whatsNew.title}

${whatsNew.notes}`;
}
async function showWhatsNew(core) {
  const state = core.settings.state();
  const message = whatsNewMessage(state.lastVersion, WHATS_NEW);
  if (message) new import_obsidian2.Notice(message, 15e3);
  if (state.lastVersion !== WHATS_NEW.version) {
    state.lastVersion = WHATS_NEW.version;
    await core.settings.save();
  }
}

// src/core/measure.js
function px(el, cssVar) {
  const raw = getComputedStyle(el).getPropertyValue(cssVar).trim();
  const value = Number.parseFloat(raw);
  if (!raw.endsWith("px") || !Number.isFinite(value)) {
    throw new Error(`${cssVar} is not a resolved length (got "${raw}")`);
  }
  return value;
}

// src/pages/geometry.logic.js
var EPS = 0.5;
function pageGeometry({ pageHeight, deskGap, linesPerPage, headerRows, footerRows }) {
  const bodyRows = linesPerPage - headerRows - footerRows;
  if (bodyRows < 1) throw new Error(`No body rows left: ${linesPerPage} lines, ${headerRows} header, ${footerRows} footer`);
  const row = pageHeight / linesPerPage;
  return {
    row,
    pageHeight,
    deskGap,
    pitch: pageHeight + deskGap,
    headerRows,
    bodyRows,
    footerRows,
    header: headerRows * row,
    body: bodyRows * row,
    footer: footerRows * row
  };
}
function sheetAt(y, g) {
  return Math.max(0, Math.floor((y + EPS) / g.pitch));
}
function bodyTop(sheet, g) {
  return sheet * g.pitch + g.header;
}
function bodyBottom(sheet, g) {
  return bodyTop(sheet, g) + g.body;
}
function fitsInBody(top, bottom, g) {
  const sheet = sheetAt(top, g);
  return top >= bodyTop(sheet, g) - EPS && bottom <= bodyBottom(sheet, g) + EPS;
}
function placeBlock(y, height, g) {
  const sheet = sheetAt(y, g);
  const top = bodyTop(sheet, g);
  if (y < top) return top;
  if (fitsInBody(y, y + height, g)) return y;
  if (y <= top + EPS) return y;
  return bodyTop(sheet + 1, g);
}
function sheetCount(y, g) {
  return y <= 0 ? 1 : sheetAt(y - 2 * EPS, g) + 1;
}
function planPages(blocks, g) {
  let shift = 0;
  let end = g.header;
  const pushes = blocks.map(({ top, height }) => {
    if (height <= 0) return 0;
    const y = top + shift;
    const placed = placeBlock(y, height, g);
    shift += placed - y;
    end = Math.max(end, placed + height);
    return placed - y;
  });
  return { pushes, sheets: sheetCount(end, g) };
}

// src/pages/pages.js
var PAGE_SETTINGS = [
  {
    key: "linesPerPage",
    section: "Page",
    name: "Lines per page",
    desc: "Lines on one A4 sheet, header and footer included. More lines make each line smaller.",
    default: 31,
    min: 20,
    max: 45,
    step: 1,
    cssVar: "--lp-lines-per-page"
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
    cssVar: "--lp-header-rows"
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
    cssVar: "--lp-footer-rows"
  }
];
var RENDER_EVERYTHING_PX = 1e7;
function supportsColumnWrap() {
  return globalThis.CSS?.supports?.("column-wrap", "wrap") === true;
}
function geometryFor(view, settings) {
  return pageGeometry({
    pageHeight: px(view.sizerEl, "--lp-page-height"),
    deskGap: px(view.sizerEl, "--lp-desk-gap"),
    linesPerPage: settings.get("linesPerPage"),
    headerRows: settings.get("headerRows"),
    footerRows: settings.get("footerRows")
  });
}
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
function describeBlocks(sizerEl, g) {
  return measureBlocks(sizerEl).filter((b) => b.height > 0.5).map(({ el, top, height }) => {
    const contentTop = top + (Number.parseFloat(el.style.paddingTop) || 0);
    const sheet = sheetAt(contentTop, g);
    return {
      sheet: sheet + 1,
      top: Math.round((contentTop - bodyTop(sheet, g)) * 10) / 10,
      height: Math.round(height * 10) / 10,
      kind: [...el.classList].join(".") || el.tagName.toLowerCase(),
      text: el.textContent.trim().slice(0, 40)
    };
  });
}
function sheetsInColumns(sizerEl, g) {
  return Math.max(1, Math.round((sizerEl.getBoundingClientRect().height + g.deskGap) / g.pitch));
}
var pagesPass = {
  name: "pages",
  order: 100,
  run(view, { undo, settings, report }) {
    const { sizerEl } = view;
    const g = geometryFor(view, settings);
    const columns = supportsColumnWrap();
    const blocks = columns ? [] : measureBlocks(sizerEl);
    const plan = columns ? null : planPages(blocks, g);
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
      sheets: () => columns ? sheetsInColumns(sizerEl, g) : plan.sheets,
      blocks: () => describeBlocks(sizerEl, g)
    };
  }
};
function register(plugin, core) {
  core.registry.registerSettings(PAGE_SETTINGS);
  core.registry.registerPass(pagesPass);
}

// src/main.js
var SchoolNotesPlugin = class extends import_obsidian3.Plugin {
  async onload() {
    const registry = createRegistry();
    const settings = createSettings({
      registry,
      loadData: () => this.loadData(),
      saveData: (data) => this.saveData(data),
      target: document.body
    });
    const pipeline = createPipeline({ registry, settings });
    const scheduler = createScheduler();
    const views = createViews({ pipeline, scheduler });
    const core = { registry, settings, views };
    this.core = core;
    this.scheduler = scheduler;
    register(this, core);
    await settings.load();
    settings.onChange(() => views.layoutAll());
    registerReportCommands(this, core, { columnWrap: supportsColumnWrap });
    const scan = () => views.scan(this.app.workspace.getLeavesOfType("markdown").map((leaf) => readingViewParts(leaf.view)));
    this.app.workspace.onLayoutReady(() => {
      scan();
      this.registerEvent(this.app.workspace.on("layout-change", scan));
      this.registerEvent(this.app.workspace.on("active-leaf-change", scan));
      this.registerEvent(this.app.workspace.on("file-open", scan));
    });
    const onFonts = () => views.layoutAll();
    document.fonts.addEventListener("loadingdone", onFonts);
    this.register(() => document.fonts.removeEventListener("loadingdone", onFonts));
    await showWhatsNew(core);
  }
  onunload() {
    this.scheduler?.cancelAll();
    this.core?.views.detachAll();
    this.core?.settings.clear();
  }
};
