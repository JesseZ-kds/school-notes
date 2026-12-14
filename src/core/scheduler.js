// Debounced layout queue: one pending layout per key, run only once scrolling has stopped.
// Created by main.js; views.js calls request() on changes and noteScroll() on scroll events.

export function createScheduler({
  delay = 100,
  scrollQuiet = 150,
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  const pending = new Map(); // key -> { fn, timer }
  const lastScroll = new Map(); // key -> time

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
    },
  };
}
