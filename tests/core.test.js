// Tests for the core: scheduler and settings (pure), and in Chromium: the undo log, the pipeline,
// the views, unloading without a trace, the report commands and the "What's new" message.

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createScheduler } from "../src/core/scheduler.js";
import { normaliseValue, settingsFromData } from "../src/core/settings.js";
import { launch, longNote, openNote } from "./lib/harness.js";

/** A clock and timers that only move when the test says so. */
function fakeTime() {
  let now = 0;
  let timers = [];
  let nextId = 1;
  return {
    now: () => now,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.push({ id, at: now + ms, fn });
      return id;
    },
    clearTimer: (id) => {
      timers = timers.filter((t) => t.id !== id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter((t) => t !== due);
        now = due.at;
        due.fn();
      }
      now = end;
    },
  };
}

describe("scheduler", () => {
  test("many requests for one view give one layout, after the delay", () => {
    const time = fakeTime();
    const s = createScheduler({ delay: 100, ...time });
    let runs = 0;
    for (let i = 0; i < 5; i++) s.request("view", () => runs++);
    time.advance(99);
    assert.equal(runs, 0);
    time.advance(1);
    assert.equal(runs, 1);
    time.advance(1000);
    assert.equal(runs, 1);
  });

  test("waits while scrolling and runs once scrolling has stopped", () => {
    const time = fakeTime();
    const s = createScheduler({ delay: 100, scrollQuiet: 150, ...time });
    let runs = 0;
    s.request("view", () => runs++);
    for (let t = 0; t <= 600; t += 50) {
      s.noteScroll("view");
      time.advance(t === 600 ? 0 : 50);
      assert.equal(runs, 0, `ran while scrolling at ${t} ms`);
    }
    // The last scroll was at 600 ms: the layout waits until 750 ms.
    time.advance(149);
    assert.equal(runs, 0);
    time.advance(1);
    assert.equal(runs, 1);
  });

  test("views are independent, and cancel stops a pending layout", () => {
    const time = fakeTime();
    const s = createScheduler({ delay: 100, ...time });
    const ran = [];
    s.request("a", () => ran.push("a"));
    s.request("b", () => ran.push("b"));
    s.noteScroll("a");
    s.cancel("b");
    time.advance(1000);
    assert.deepEqual(ran, ["a"]);
    assert.equal(s.size, 0);
  });
});

describe("settings", () => {
  const entry = { key: "lines", default: 31, min: 20, max: 45, step: 1 };

  test("values are clamped, rounded to the step, and fall back to the default", () => {
    assert.equal(normaliseValue(entry, 40), 40);
    assert.equal(normaliseValue(entry, 99), 45);
    assert.equal(normaliseValue(entry, 3), 20);
    assert.equal(normaliseValue(entry, 30.6), 31);
    assert.equal(normaliseValue(entry, "40"), 31);
    assert.equal(normaliseValue(entry, Number.NaN), 31);
    assert.equal(normaliseValue(entry, undefined), 31);
  });

  test("saved data fills every schema entry, unknown keys are dropped", () => {
    assert.deepEqual(settingsFromData([entry], { lines: 25, old: 1 }), { lines: 25 });
    assert.deepEqual(settingsFromData([entry], undefined), { lines: 31 });
  });
});

describe("in Chromium", () => {
  let browser;
  before(async () => {
    browser = await launch();
  });
  after(() => browser.close());

  test("undo restores the DOM exactly, for every kind of change", async () => {
    const page = await openNote(browser, "# x", { load: false });
    const result = await page.evaluate(() => {
      const host = document.createElement("div");
      host.innerHTML = '<p class="a" style="color: red;">text</p><p>plain</p><span>old</span>';
      document.body.append(host);
      const before = host.innerHTML;
      const [styled, plain, span] = host.children;
      const undo = window.lp.createUndoLog();
      const obj = { kept: 1 };
      undo.addClass(styled, "b");
      undo.addClass(styled, "a"); // already there: nothing to undo
      undo.addClass(plain, "c");
      undo.setStyle(styled, "color", "blue");
      undo.setStyle(styled, "margin-top", "5px");
      undo.setStyle(plain, "--lp-x", "3");
      undo.setStyle(plain, "--lp-x", "4");
      undo.insert(document.createElement("hr"), host, plain);
      undo.setText(span, "new");
      undo.setProp(obj, "kept", 2);
      undo.setProp(obj, "added", 3);
      const changed = host.innerHTML !== before && obj.kept === 2;
      undo.revertAll();
      return { changed, same: host.innerHTML === before, after: host.innerHTML, before, obj, size: undo.size };
    });
    assert.ok(result.changed);
    assert.equal(result.after, result.before);
    assert.deepEqual(result.obj, { kept: 1 });
    assert.equal(result.size, 0);
    await page.close();
  });

  for (const columns of [true, false]) {
    test(`pipeline is idempotent (${columns ? "columns" : "pushed blocks"})`, async () => {
      const page = await openNote(browser, longNote(40), { columns });
      const [first, second, third] = await page.evaluate(() => {
        const html = () => document.querySelector(".markdown-reading-view").outerHTML;
        window.lp.layoutNow();
        const a = html();
        window.lp.layoutNow();
        const b = html();
        window.lp.layoutNow();
        return [a, b, html()];
      });
      assert.equal(second, first);
      assert.equal(third, first);
      await page.close();
    });
  }

  test("a failing pass is logged once by name and the other passes still run", async () => {
    const page = await openNote(browser, longNote(40), { columns: false });
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const report = await page.evaluate(() => {
      window.lp.plugin.core.registry.registerPass({ name: "broken", order: 50, run: () => { throw new Error("boom"); } });
      window.lp.layoutNow();
      window.lp.layoutNow();
      return window.lp.report();
    });
    assert.equal(report.pages.sheets, 3);
    assert.deepEqual(report.timings.map((t) => t.pass), ["broken", "pages"]);
    assert.equal(errors.filter((e) => e.includes('"broken"')).length, 1);
    await page.close();
  });

  test("turning the plugin off leaves no trace", async () => {
    const page = await openNote(browser, longNote(40), { load: false });
    const before = await page.evaluate(() => window.lp.snapshot());
    const result = await page.evaluate(async (manifest) => {
      await window.lp.load({ manifest, path: "Note.md" });
      window.lp.layoutNow();
      const renderer = window.lp.plugin.app.workspace.getLeavesOfType("markdown")[0].view.previewMode.renderer;
      const duringLayout = renderer.renderExtraMinPx;
      window.lp.plugin.unload();
      return { duringLayout, afterUnload: renderer.renderExtraMinPx, handlers: window.lp.plugin.app.workspace.handlerCount() };
    }, { id: "school-notes-plugin", version: "test" });
    await page.waitForTimeout(300); // anything still scheduled would have run by now
    assert.equal(await page.evaluate(() => window.lp.snapshot()), before);
    assert.equal(result.duringLayout, 1e7);
    assert.equal(result.afterUnload, 500);
    assert.equal(result.handlers, 0);
    await page.close();
  });

  test("the view lays itself out after a change, without being asked", async () => {
    const page = await openNote(browser, longNote(40));
    await page.waitForFunction(() => window.lp.view()?.report?.pages);
    const before = await page.evaluate(() => window.lp.report().pages.sheets);
    // Obsidian re-renders: a new section appears, the layout follows. How many sheets it fills depends
    // on the fonts of the machine, so the test only asks for more sheets than before.
    await page.evaluate(() => {
      const div = document.createElement("div");
      div.className = "el-p";
      div.innerHTML = `<p>${"More text. ".repeat(400)}</p>`;
      document.querySelector(".mod-footer").before(div);
    });
    await page.waitForFunction((sheets) => window.lp.report().pages.sheets > sheets, before);
    await page.close();
  });

  test("debug info and layout report are copied to the clipboard", async () => {
    const page = await openNote(browser, longNote(40), { title: "Cells" });
    const copied = await page.evaluate(async () => {
      const texts = [];
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => texts.push(t) } });
      window.lp.layoutNow();
      const commands = window.lp.plugin.commands;
      for (const c of commands) await c.callback();
      return { ids: commands.map((c) => c.id), texts };
    });
    assert.deepEqual(copied.ids, ["paper-copy-debug-info", "paper-layout-report"]);
    const [debug, layout] = copied.texts;
    assert.match(debug, /Plugin: test/);
    assert.match(debug, /Note: Cells\.md/);
    assert.match(debug, /lined-paper/);
    assert.match(debug, /"linesPerPage":31/);
    assert.match(layout, /Paging: columns, 3 sheet\(s\)/);
    assert.match(layout, /3 header \+ 27 body \+ 1 footer rows/);
    assert.match(layout, /\n {2}3\t[\d.]+\t[\d.]+\tel-p\tParagraph 40/);
    await page.close();
  });

  test("What's new shows once after an update, never on a fresh install", async () => {
    const shown = async (data) => {
      const page = await openNote(browser, "# x", { data });
      const result = await page.evaluate(() => ({ notices: window.lp.Notice.shown, last: window.lp.plugin.data.state.lastVersion }));
      await page.close();
      return result;
    };
    const fresh = await shown(null);
    assert.deepEqual(fresh.notices, []);
    const updated = await shown({ state: { lastVersion: "0.0.1" } });
    assert.equal(updated.notices.length, 1);
    assert.match(updated.notices[0], new RegExp(`School notes ${updated.last}: `));
    const again = await shown({ state: { lastVersion: updated.last } });
    assert.deepEqual(again.notices, []);
  });
});
