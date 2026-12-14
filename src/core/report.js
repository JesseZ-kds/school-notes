// The two bug-report commands: "Paper: copy debug info" and "Paper: layout report".
// Registered by main.js (1.1.0 moves them to registry.commands); tested end to end in tests/core.test.js.

import { apiVersion, MarkdownView, Notice } from "obsidian";
import { readingViewParts } from "./views.js";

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
    `Settings: ${JSON.stringify(info.settings)}`,
  ].join("\n");
}

const round = (n) => Math.round(n * 100) / 100;

function formatLayoutReport(notePath, report) {
  if (!report) return `School notes layout report\nNote: ${notePath}\nNo layout: not a lined-paper note, or not in reading view.`;
  const lines = ["School notes layout report", `Note: ${notePath}`];
  const pages = report.pages;
  if (pages) {
    const g = pages.geometry;
    lines.push(
      `Paging: ${pages.mode}, ${pages.sheets()} sheet(s)`,
      `Sheet: row ${round(g.row)} px, ${g.headerRows} header + ${g.bodyRows} body + ${g.footerRows} footer rows, desk gap ${round(g.deskGap)} px`,
    );
  }
  lines.push(`Timings: ${report.timings.map((t) => `${t.pass} ${round(t.ms)} ms`).join(", ")}; total ${round(report.totalMs)} ms`);
  if (pages) {
    lines.push("Blocks (sheet, px below the body top, height, kind, text):");
    for (const b of pages.blocks()) lines.push(`  ${b.sheet}\t${b.top}\t${b.height}\t${b.kind}\t${b.text}`);
  }
  return lines.join("\n");
}

async function copy(text) {
  await navigator.clipboard.writeText(text);
  new Notice("School notes: copied to the clipboard.");
}

function activeNote(plugin, core) {
  const markdownView = plugin.app.workspace.getActiveViewOfType(MarkdownView);
  const parts = readingViewParts(markdownView);
  return {
    path: markdownView?.file?.path ?? null,
    previewEl: parts?.previewEl ?? null,
    view: parts ? core.views.viewFor(parts.previewEl) : null,
  };
}

export function registerReportCommands(plugin, core, { columnWrap }) {
  plugin.addCommand({
    id: "paper-copy-debug-info",
    name: "Paper: copy debug info",
    callback: () => {
      const note = activeNote(plugin, core);
      const browser = navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] ?? navigator.userAgent;
      return copy(
        formatDebugInfo({
          pluginVersion: plugin.manifest.version,
          obsidianVersion: apiVersion,
          browser,
          theme: plugin.app.vault.getConfig?.("cssTheme") || "default",
          dark: document.body.classList.contains("theme-dark"),
          columnWrap: columnWrap(),
          notePath: note.path,
          noteClasses: note.previewEl?.className,
          settings: core.settings.all(),
        }),
      );
    },
  });

  plugin.addCommand({
    id: "paper-layout-report",
    name: "Paper: layout report",
    callback: () => {
      const note = activeNote(plugin, core);
      return copy(formatLayoutReport(note.path ?? "(no note open)", note.view?.report ?? null));
    },
  });
}
