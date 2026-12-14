// The plugin: wiring only. Builds the core, registers the features, connects Obsidian's events.
// Loaded by Obsidian; everything it starts is stopped again in onunload.

import { Plugin } from "obsidian";
import { createPipeline } from "./core/pipeline.js";
import { createRegistry } from "./core/registry.js";
import { registerReportCommands } from "./core/report.js";
import { createScheduler } from "./core/scheduler.js";
import { createSettings } from "./core/settings.js";
import { readingViewParts, createViews } from "./core/views.js";
import { showWhatsNew } from "./core/whats-new.js";
import { register as registerPages, supportsColumnWrap } from "./pages/pages.js";

export default class SchoolNotesPlugin extends Plugin {
  async onload() {
    const registry = createRegistry();
    const settings = createSettings({
      registry,
      loadData: () => this.loadData(),
      saveData: (data) => this.saveData(data),
      target: document.body,
    });
    const pipeline = createPipeline({ registry, settings });
    const scheduler = createScheduler();
    const views = createViews({ pipeline, scheduler });
    const core = { registry, settings, views };
    this.core = core;
    this.scheduler = scheduler;

    registerPages(this, core);

    await settings.load();
    settings.onChange(() => views.layoutAll());
    registerReportCommands(this, core, { columnWrap: supportsColumnWrap });

    const scan = () =>
      views.scan(this.app.workspace.getLeavesOfType("markdown").map((leaf) => readingViewParts(leaf.view)));
    this.app.workspace.onLayoutReady(() => {
      scan();
      this.registerEvent(this.app.workspace.on("layout-change", scan));
      this.registerEvent(this.app.workspace.on("active-leaf-change", scan));
      this.registerEvent(this.app.workspace.on("file-open", scan));
    });

    // Text measured before a font arrives is the wrong height.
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
}
