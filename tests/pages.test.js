// Tests for the A4 pages: the geometry maths (pure), and in Chromium, with Obsidian's CSS, the sample
// notes on their sheets in both paging modes (CSS columns, and blocks pushed by the pass).

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { ROOT } from "../scripts/build.js";
import { bodyBottom, bodyTop, fitsInBody, pageGeometry, placeBlock, planPages, sheetAt, sheetCount } from "../src/pages/geometry.logic.js";
import { launch, longNote, openNote } from "./lib/harness.js";

const A4 = 1122.52; // 297 mm in CSS px
const sample = (name) => fs.readFileSync(path.join(ROOT, "test-vault/0.1 Pages", `${name}.md`), "utf8");
const geometry = (over = {}) => pageGeometry({ pageHeight: A4, deskGap: 30, linesPerPage: 31, headerRows: 3, footerRows: 1, ...over });

describe("geometry", () => {
  test("a sheet is whole rows: header + body + footer = the page", () => {
    for (const [lines, header, footer] of [[31, 3, 1], [20, 1, 0], [45, 6, 4], [33, 2, 2]]) {
      const g = geometry({ linesPerPage: lines, headerRows: header, footerRows: footer });
      assert.equal(g.headerRows + g.bodyRows + g.footerRows, lines);
      assert.ok(Math.abs(g.header + g.body + g.footer - A4) < 1e-9);
      assert.ok(Math.abs(g.row * lines - A4) < 1e-9);
      assert.equal(g.pitch, A4 + 30);
    }
  });

  test("a sheet without body rows is refused", () => {
    assert.throws(() => geometry({ linesPerPage: 20, headerRows: 15, footerRows: 5 }), /No body rows/);
  });

  test("sheets, body tops and body bottoms", () => {
    const g = geometry();
    assert.equal(sheetAt(0, g), 0);
    assert.equal(sheetAt(g.pitch - 1, g), 0);
    assert.equal(sheetAt(g.pitch, g), 1);
    assert.equal(bodyTop(2, g), 2 * g.pitch + g.header);
    assert.equal(bodyBottom(0, g), g.header + g.body);
  });

  test("a block that crosses a footer starts on the next sheet", () => {
    const g = geometry();
    const top = bodyTop(0, g);
    assert.equal(placeBlock(top + 10, 50, g), top + 10, "fits");
    assert.equal(placeBlock(bodyBottom(0, g) - 40, 50, g), bodyTop(1, g), "would cross the footer");
    assert.equal(placeBlock(bodyBottom(0, g) - 50, 50, g), bodyBottom(0, g) - 50, "ends exactly on the body bottom");
    assert.equal(placeBlock(bodyBottom(0, g) + 5, 10, g), bodyTop(1, g), "starts in the footer");
    assert.equal(placeBlock(g.pitch - 5, 10, g), bodyTop(1, g), "starts on the desk");
    assert.equal(placeBlock(0, 10, g), top, "starts in the header");
    assert.equal(placeBlock(top, g.body * 2, g), top, "taller than a body: stays at a body top");
    assert.equal(placeBlock(top + 100, g.body * 2, g), bodyTop(1, g), "taller than a body, not at a top: moves to one");
  });

  test("planned pushes add up, and every block ends in a body", () => {
    const g = geometry();
    const blocks = [];
    let y = g.header;
    for (let i = 0; i < 60; i++) {
      const height = 20 + ((i * 37) % 90);
      blocks.push({ top: y, height });
      y += height + 4;
    }
    const { pushes, sheets } = planPages(blocks, g);
    let shift = 0;
    blocks.forEach((b, i) => {
      shift += pushes[i];
      assert.ok(fitsInBody(b.top + shift, b.top + shift + b.height, g), `block ${i} crosses a footer`);
    });
    assert.equal(sheets, sheetCount(blocks.at(-1).top + shift + blocks.at(-1).height, g));
    assert.ok(sheets >= 5);
  });

  test("sheet count: content that ends on a body bottom needs no extra sheet", () => {
    const g = geometry();
    assert.equal(sheetCount(0, g), 1);
    assert.equal(sheetCount(bodyBottom(0, g), g), 1);
    assert.equal(sheetCount(bodyBottom(1, g), g), 2);
    assert.equal(sheetCount(bodyTop(2, g) + 1, g), 3);
  });
});

describe("in Chromium", () => {
  let browser;
  before(async () => {
    browser = await launch();
  });
  after(() => browser.close());

  for (const columns of [true, false]) {
    const mode = columns ? "columns" : "pushed blocks";

    test(`the three-page sample gives three whole sheets, no line crosses a footer (${mode})`, async () => {
      for (const dark of [false, true]) {
        const page = await openNote(browser, sample("Three pages"), { columns, dark, title: "Three pages" });
        await page.evaluate(() => window.lp.layoutNow());
        const report = await page.evaluate(() => window.lp.report());
        const g = report.pages.geometry;
        assert.equal(report.pages.mode, mode);
        assert.equal(report.pages.sheets, 3);
        assert.ok(Math.abs((await page.evaluate(() => window.lp.sizerHeight())) - (3 * g.pitch - g.deskGap)) < 1);
        const boxes = await page.evaluate(() => window.lp.lineBoxes());
        assert.ok(boxes.length > 60, `only ${boxes.length} line boxes`);
        for (const box of boxes) assert.ok(fitsInBody(box.top, box.bottom, g), `"${box.text}" crosses a footer at ${box.top}-${box.bottom}`);
        assert.ok(boxes.some((b) => sheetAt(b.top, g) === 2), "nothing on sheet 3");
        await page.close();
      }
    });

    test(`a one-page note is one sheet, with no empty second sheet (${mode})`, async () => {
      const page = await openNote(browser, sample("One page"), { columns });
      await page.evaluate(() => window.lp.layoutNow());
      const report = await page.evaluate(() => window.lp.report());
      assert.equal(report.pages.sheets, 1);
      assert.ok(Math.abs((await page.evaluate(() => window.lp.sizerHeight())) - report.pages.geometry.pageHeight) < 1);
      await page.close();
    });

    test(`a 10-page note lays out in under 50 ms (${mode})`, async () => {
      const page = await openNote(browser, longNote(150), { columns });
      const times = await page.evaluate(() => {
        const sizer = document.querySelector(".markdown-preview-sizer");
        const runs = [];
        for (let i = 0; i < 5; i++) {
          const t0 = performance.now();
          window.lp.layoutNow();
          sizer.getBoundingClientRect(); // include the browser's own layout of the result
          runs.push(performance.now() - t0);
        }
        return { runs, sheets: window.lp.report().pages.sheets };
      });
      assert.ok(times.sheets >= 10, `only ${times.sheets} sheets`);
      const median = times.runs.sort((a, b) => a - b)[2];
      assert.ok(median < 50, `median ${median.toFixed(1)} ms`);
    });
  }

  test("removing the class restores the normal note exactly", async () => {
    const page = await openNote(browser, sample("Three pages"), { load: false });
    const plain = await page.evaluate(() => {
      const preview = document.querySelector(".markdown-preview-view");
      preview.classList.remove("lined-paper");
      const html = document.querySelector(".markdown-reading-view").outerHTML;
      preview.classList.add("lined-paper");
      return html;
    });
    await page.evaluate((manifest) => window.lp.load({ manifest, path: "Three pages.md" }), { id: "school-notes-plugin", version: "test" });
    await page.evaluate(() => window.lp.layoutNow());
    assert.equal(await page.evaluate(() => window.lp.report().pages.sheets), 3);
    await page.evaluate(() => document.querySelector(".markdown-preview-view").classList.remove("lined-paper"));
    await page.waitForFunction(() => window.lp.view().report === null);
    assert.equal(await page.evaluate(() => document.querySelector(".markdown-reading-view").outerHTML), plain);
    // And back: adding the class lays it out again on its own.
    await page.evaluate(() => document.querySelector(".markdown-preview-view").classList.add("lined-paper"));
    await page.waitForFunction(() => window.lp.view().report?.pages);
    await page.close();
  });

  test("a note without the class is never touched", async () => {
    const page = await openNote(browser, sample("Plain note"), { load: false });
    const before = await page.evaluate(() => document.querySelector(".markdown-reading-view").outerHTML);
    await page.evaluate((manifest) => window.lp.load({ manifest, path: "Plain note.md" }), { id: "school-notes-plugin", version: "test" });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.querySelector(".markdown-reading-view").outerHTML), before);
    assert.equal(await page.evaluate(() => window.lp.view().report), null);
    await page.close();
  });

  test("a changed setting lays out again, and CSS and the maths agree on the row", async () => {
    const page = await openNote(browser, sample("Three pages"));
    await page.evaluate(() => window.lp.layoutNow());
    await page.evaluate(() => window.lp.plugin.core.settings.set("linesPerPage", 40));
    await page.waitForFunction(() => window.lp.report().pages.geometry.bodyRows === 36);
    const { row, cssRow } = await page.evaluate(() => ({
      row: window.lp.report().pages.geometry.row,
      cssRow: Number.parseFloat(getComputedStyle(document.querySelector(".markdown-preview-sizer")).getPropertyValue("--lp-row")),
    }));
    assert.ok(Math.abs(row - A4 / 40) < 0.01);
    assert.ok(Math.abs(cssRow - row) < 0.01);
    await page.close();
  });

  test("sections Obsidian left off the page are asked for", async () => {
    const page = await openNote(browser, longNote(5));
    const queued = await page.evaluate(() => {
      const renderer = window.lp.plugin.app.workspace.getLeavesOfType("markdown")[0].view.previewMode.renderer;
      const offPage = document.createElement("div");
      Object.defineProperty(renderer, "sections", { get: () => [{ el: offPage, shown: true }] });
      const before = renderer.queued;
      window.lp.layoutNow();
      return renderer.queued - before;
    });
    assert.equal(queued, 1);
    await page.close();
  });
});
