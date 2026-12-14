// Packs the release zip: school-notes-plugin/{main.js, manifest.json, styles.css}, ready to unzip into a vault.
// Run by `npm run package`; writes dist/school-notes-plugin-<version>.zip. Uses only Node's zlib.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ROOT, staleFiles } from "./build.js";

const FILES = ["main.js", "manifest.json", "styles.css"];

/** A minimal zip (deflate, no extras) of [{ name, data }]. */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const packed = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(0x00210000, 10); // 1980-01-01, so the same files always give the same zip
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    local.copy(central, 8, 6, 30);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, packed);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}

const stale = await staleFiles();
if (stale.length) {
  console.error(`Out of date: ${stale.join(", ")}. Run npm run build first.`);
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
const entries = FILES.map((name) => ({ name: `${manifest.id}/${name}`, data: fs.readFileSync(path.join(ROOT, name)) }));
fs.mkdirSync(path.join(ROOT, "dist"), { recursive: true });
const out = path.join(ROOT, "dist", `${manifest.id}-${manifest.version}.zip`);
fs.writeFileSync(out, zip(entries));
console.log(`Wrote ${path.relative(ROOT, out)}`);
