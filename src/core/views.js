// Finds reading views, keeps per-view state, and watches them for anything that needs a new layout.
// Created by main.js; the workspace events in main.js call scan() with every markdown leaf.

import { createUndoLog } from "./undo.js";

const PAPER_CLASS = "lined-paper";

/** The parts of an Obsidian reading view a layout needs, from a MarkdownView (null when not rendered yet). */
export function readingViewParts(markdownView) {
  const mode = markdownView?.previewMode;
  const previewEl = mode?.containerEl?.querySelector(":scope > .markdown-preview-view");
  const sizerEl = previewEl?.querySelector(":scope > .markdown-preview-sizer");
  if (!previewEl || !sizerEl) return null;
  return { previewEl, sizerEl, renderer: mode.renderer ?? null };
}

export function createViews({ pipeline, scheduler }) {
  const byPreview = new WeakMap(); // previewEl -> view
  const attached = new Set();

  const isPaper = (view) => view.previewEl.classList.contains(PAPER_CLASS);
  // A reading view hidden behind editing view has no layout to measure; its resize brings it back.
  const isShown = (view) => view.previewEl.isConnected && view.previewEl.offsetParent !== null;

  function layout(view) {
    if (!view.previewEl.isConnected) return;
    view.wasPaper = isPaper(view);
    if (!view.wasPaper) pipeline.clear(view);
    else if (isShown(view)) pipeline.run(view);
    view.observer.takeRecords(); // our own writes must not trigger another layout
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
    view.onLoad = () => schedule(view); // a picture finished loading and changed its height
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
    },
  };
}
