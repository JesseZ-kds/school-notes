// The "What's new" message: after an update, a notice with this version's CHANGELOG section.
// Called once by main.js on load; the build embeds the section as __WHATS_NEW__ from CHANGELOG.md.

/* global __WHATS_NEW__ */
import { Notice } from "obsidian";

const WHATS_NEW = __WHATS_NEW__;

/** The message to show, or null: nothing on a fresh install, nothing twice. */
function whatsNewMessage(lastVersion, whatsNew) {
  if (!lastVersion || lastVersion === whatsNew.version) return null;
  return `School notes ${whatsNew.version}: ${whatsNew.title}\n\n${whatsNew.notes}`;
}

export async function showWhatsNew(core) {
  const state = core.settings.state();
  const message = whatsNewMessage(state.lastVersion, WHATS_NEW);
  if (message) new Notice(message, 15000);
  if (state.lastVersion !== WHATS_NEW.version) {
    state.lastVersion = WHATS_NEW.version;
    await core.settings.save();
  }
}
