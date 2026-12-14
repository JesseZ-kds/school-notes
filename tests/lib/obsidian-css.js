// Obsidian's own app.css, so layout tests and shots use the real styles. Never committed: it is
// downloaded once from Obsidian's official GitHub release into .cache/, checked against its published hash.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT } from "../../scripts/build.js";

// From desktop-releases.json in obsidianmd/obsidian-releases.
const VERSION = "1.15.1";
const URL = `https://github.com/obsidianmd/obsidian-releases/releases/download/v${VERSION}/obsidian-${VERSION}.asar.gz`;
const SHA256 = "P2gIwUIEBjNJ1aelm58vY3lYBj+oXu6+dn4T4G0xTA8=";

const cacheFile = path.join(ROOT, ".cache", `obsidian-${VERSION}`, "app.css");

/** One file out of an asar archive: a JSON index after a small header, then the files back to back. */
function fileFromAsar(asar, name) {
  const headerSize = asar.readUInt32LE(4);
  const jsonSize = asar.readUInt32LE(12);
  const index = JSON.parse(asar.subarray(16, 16 + jsonSize).toString("utf8"));
  const entry = index.files[name];
  const start = 8 + headerSize + Number(entry.offset);
  return asar.subarray(start, start + entry.size);
}

export async function obsidianCss() {
  if (fs.existsSync(cacheFile)) return fs.readFileSync(cacheFile, "utf8");
  let gz;
  try {
    const res = await fetch(URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    gz = Buffer.from(await res.arrayBuffer());
  } catch (err) {
    throw new Error(`Could not download Obsidian ${VERSION} for its CSS (${err.message}). Behind a proxy, run with NODE_USE_ENV_PROXY=1.`);
  }
  const hash = crypto.createHash("sha256").update(gz).digest("base64");
  if (hash !== SHA256) throw new Error(`Obsidian ${VERSION} download has the wrong hash`);
  const css = fileFromAsar(zlib.gunzipSync(gz), "app.css").toString("utf8");
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, css);
  return css;
}
