// The settings: schema entries registered by features, loaded and saved with the plugin's data,
// applied as CSS variables on <body>. Created by main.js; read by passes through core.settings.

/** Fits a saved value to its schema entry; anything unusable falls back to the default. */
export function normaliseValue(entry, value) {
  if (typeof entry.default === "number") {
    const n = typeof value === "number" ? value : Number.NaN;
    if (!Number.isFinite(n)) return entry.default;
    const stepped = entry.step ? Math.round(n / entry.step) * entry.step : n;
    return Math.min(entry.max ?? Infinity, Math.max(entry.min ?? -Infinity, stepped));
  }
  return typeof value === typeof entry.default ? value : entry.default;
}

/** Every schema entry's value from saved data, defaults where missing or invalid. */
export function settingsFromData(entries, saved = {}) {
  const values = {};
  for (const entry of entries) values[entry.key] = normaliseValue(entry, saved[entry.key]);
  return values;
}

export function createSettings({ registry, loadData, saveData, target }) {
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
      const data = (await loadData()) ?? {};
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
    },
  };
}
