// Copies the version npm just wrote into package.json to manifest.json and versions.json.
// Run by npm as the "version" script of `npm version minor|patch`.

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./build.js";

const read = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8"));
const write = (name, data) => fs.writeFileSync(path.join(ROOT, name), `${JSON.stringify(data, null, 2)}\n`);

const version = process.env.npm_package_version ?? read("package.json").version;
const manifest = read("manifest.json");
manifest.version = version;
write("manifest.json", manifest);

const versions = read("versions.json");
versions[version] = manifest.minAppVersion;
write("versions.json", versions);

console.log(`manifest.json and versions.json now at ${version}.`);
