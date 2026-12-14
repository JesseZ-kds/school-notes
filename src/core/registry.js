// Where features plug into the system: one register function per kind of thing a feature adds.
// Created by main.js; each feature's register(plugin, core) calls these.
// Later versions add commands (1.1.0), toolbar items (1.6.0) and side views (1.10.0) here.

export function createRegistry() {
  const passes = [];
  const settings = [];

  return {
    /** A layout pass: { name, order, run(view, ctx) }. Passes run in ascending order. */
    registerPass(pass) {
      if (passes.some((p) => p.name === pass.name)) throw new Error(`Pass "${pass.name}" registered twice`);
      passes.push(pass);
      passes.sort((a, b) => a.order - b.order);
    },

    /** Settings schema entries: { key, name, desc, section, default, min, max, step, cssVar }. */
    registerSettings(entries) {
      for (const entry of entries) {
        if (settings.some((s) => s.key === entry.key)) throw new Error(`Setting "${entry.key}" registered twice`);
        settings.push(entry);
      }
    },

    get passes() {
      return passes;
    },

    get settings() {
      return settings;
    },
  };
}
