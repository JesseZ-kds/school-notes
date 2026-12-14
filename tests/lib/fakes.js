// Small stand-ins for the Obsidian API, bundled into the test page in place of the "obsidian" module.
// Only what the plugin uses; each fake records what was done to it so tests can check.

export const apiVersion = "1.15.1 (test fake)";

export class Notice {
  static shown = [];
  constructor(message) {
    Notice.shown.push(message);
  }
}

export class MarkdownView {}

export class Plugin {
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest;
    this.commands = [];
    this.cleanups = [];
    this.data = null;
  }
  addCommand(command) {
    this.commands.push(command);
    return command;
  }
  registerEvent(ref) {
    this.cleanups.push(() => ref.off());
  }
  register(fn) {
    this.cleanups.push(fn);
  }
  async loadData() {
    return this.data;
  }
  async saveData(data) {
    this.data = JSON.parse(JSON.stringify(data));
  }
  /** What Obsidian does when the plugin is turned off. */
  unload() {
    this.onunload();
    for (const fn of this.cleanups.splice(0)) fn();
  }
}

/** Obsidian's internal preview renderer, reduced to the fields the pages pass touches. */
export function fakeRenderer(sizerEl) {
  return {
    renderExtraMinPx: 500,
    queued: 0,
    get sections() {
      return [...sizerEl.children].map((el) => ({ el, shown: true }));
    },
    queueRender() {
      this.queued++;
    },
  };
}

/** An app with one markdown leaf showing the reading view found in the document. */
export function fakeApp({ readingViewEl, path }) {
  const handlers = new Map();
  const sizerEl = readingViewEl.querySelector(".markdown-preview-sizer");
  const view = Object.assign(new MarkdownView(), {
    file: { path },
    previewMode: { containerEl: readingViewEl, renderer: fakeRenderer(sizerEl) },
  });
  const leaf = { view };
  return {
    vault: { getConfig: (key) => (key === "cssTheme" ? "" : undefined) },
    workspace: {
      onLayoutReady: (fn) => fn(),
      getLeavesOfType: (type) => (type === "markdown" ? [leaf] : []),
      getActiveViewOfType: (type) => (view instanceof type ? view : null),
      on(name, fn) {
        if (!handlers.has(name)) handlers.set(name, new Set());
        handlers.get(name).add(fn);
        return { off: () => handlers.get(name).delete(fn) };
      },
      trigger(name) {
        for (const fn of handlers.get(name) ?? []) fn();
      },
      handlerCount: () => [...handlers.values()].reduce((n, set) => n + set.size, 0),
    },
  };
}
