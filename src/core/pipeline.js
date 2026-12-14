// Runs the registered layout passes on one view: undo everything from the last run, then each pass in order.
// Created by main.js; views.js calls run() for lined-paper views and clear() for all others.

export function createPipeline({ registry, settings, log = console.error, now = () => performance.now() }) {
  const failed = new Set(); // pass names already logged, so a broken pass does not flood the console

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
