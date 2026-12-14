// Runs the tests of one feature: `npm run test:quick -- pages` runs tests/pages.test.js.
// Run by `npm run test:quick`; without a name it lists the test files.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "./build.js";

const feature = process.argv[2];
const testsDir = path.join(ROOT, "tests");
const available = fs.readdirSync(testsDir).filter((f) => f.endsWith(".test.js")).map((f) => f.replace(".test.js", ""));

if (!feature || !available.includes(feature)) {
  console.error(`Usage: npm run test:quick -- <feature>\nFeatures: ${available.join(", ")}`);
  process.exit(1);
}

const result = spawnSync(process.execPath, ["--test", path.join(testsDir, `${feature}.test.js`)], { stdio: "inherit" });
process.exit(result.status ?? 1);
