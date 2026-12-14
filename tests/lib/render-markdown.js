// Turns a sample note into the HTML of an Obsidian reading view: the same wrappers, classes and one
// section <div class="el-…"> per block. Used by the harness and by shots; Node only.

import { marked } from "marked";

/** The note's frontmatter (only what the tests need: cssclasses) and its body. */
export function parseNote(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { cssclasses: [], body: text };
  const yaml = match[1];
  let cssclasses = [];
  const inline = yaml.match(/^cssclasses:\s*\[(.*)\]\s*$/m);
  const block = yaml.match(/^cssclasses:\s*\n((?:\s*-\s*.+\n?)+)/m);
  if (inline) cssclasses = inline[1].split(",");
  else if (block) cssclasses = block[1].split("\n").map((l) => l.replace(/^\s*-\s*/, ""));
  cssclasses = cssclasses.map((c) => c.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  return { cssclasses, body: text.slice(match[0].length) };
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Obsidian puts a bullet span in front of every unordered list item. */
function obsidianLists(html) {
  return html.replace(/<ul>/g, '<ul class="has-list-bullet">').replace(/<li>/g, '<li><span class="list-bullet"></span>');
}

function sections(body) {
  return marked
    .lexer(body)
    .filter((token) => token.type !== "space")
    .map((token) => {
      const html = obsidianLists(marked.parser([token]).trim());
      const tag = html.match(/^<([a-z0-9]+)/i)?.[1]?.toLowerCase() ?? "div";
      return `<div class="el-${tag}">${html}</div>`;
    });
}

/** The reading view of a note, as Obsidian 1.15 builds it, with every section rendered. */
export function renderReadingView(text, title) {
  const { cssclasses, body } = parseNote(text);
  const viewClasses = ["markdown-preview-view", "markdown-rendered", "node-insert-event", "is-readable-line-width", "allow-fold-headings", "allow-fold-lists", "show-indentation-guide", "show-properties", ...cssclasses];
  return [
    '<div class="markdown-reading-view" style="width: 100%; height: 100%;">',
    `<div class="${viewClasses.join(" ")}" tabindex="-1" style="tab-size: 4;">`,
    '<div class="markdown-preview-sizer markdown-preview-section">',
    '<div class="markdown-preview-pusher" style="width: 1px; height: 0.1px; margin-bottom: 0px;"></div>',
    `<div class="mod-header mod-ui"><div class="inline-title" tabindex="-1">${escapeHtml(title)}</div></div>`,
    ...sections(body),
    '<div class="mod-footer mod-ui"></div>',
    "</div></div></div>",
  ].join("");
}
