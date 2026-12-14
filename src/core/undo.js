// The undo log: every change a layout pass makes to the rendered page, recorded so it can be reverted.
// Created per view by the pipeline; passes write through it (ctx.undo) and never touch the DOM directly.

/** Remembers an attribute that did not exist, so reverting can remove it instead of leaving it empty. */
function attributeGuard(el, name) {
  const had = el.hasAttribute(name);
  return () => {
    if (!had && el.getAttribute(name) === "") el.removeAttribute(name);
  };
}

export function createUndoLog() {
  const reverts = [];

  return {
    get size() {
      return reverts.length;
    },

    addClass(el, cls) {
      if (el.classList.contains(cls)) return;
      const guard = attributeGuard(el, "class");
      el.classList.add(cls);
      reverts.push(() => {
        el.classList.remove(cls);
        guard();
      });
    },

    setStyle(el, prop, value) {
      const old = el.style.getPropertyValue(prop);
      const priority = el.style.getPropertyPriority(prop);
      const guard = attributeGuard(el, "style");
      el.style.setProperty(prop, value);
      reverts.push(() => {
        if (old) el.style.setProperty(prop, old, priority);
        else el.style.removeProperty(prop);
        guard();
      });
    },

    insert(el, parent, before = null) {
      parent.insertBefore(el, before);
      reverts.push(() => el.remove());
    },

    setText(node, text) {
      const old = node.textContent;
      node.textContent = text;
      reverts.push(() => {
        node.textContent = old;
      });
    },

    /** For a plain object property, such as a setting on Obsidian's renderer. */
    setProp(obj, key, value) {
      const had = Object.prototype.hasOwnProperty.call(obj, key);
      const old = obj[key];
      obj[key] = value;
      reverts.push(() => {
        if (had) obj[key] = old;
        else delete obj[key];
      });
    },

    revertAll() {
      while (reverts.length) reverts.pop()();
    },
  };
}
