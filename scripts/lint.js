// Checks the project: main.js parses, JSON is valid, CSS balances, built files are current,
// and every place that holds the version agrees. Run by `npm run lint`; exits 1 on any problem.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { ROOT, staleFiles, whatsNew } from "./build.js";

const problems = [];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function filesUnder(dir, ext) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
}

function checkParses() {
  try {
    new vm.Script(read("main.js"), { filename: "main.js" });
  } catch (err) {
    problems.push(`main.js does not parse: ${err.message}`);
  }
}

function checkJson() {
  const files = ["package.json", "manifest.json", "versions.json", ...filesUnder("test-vault/.obsidian", ".json")];
  for (const file of files) {
    try {
      JSON.parse(read(file));
    } catch (err) {
      problems.push(`${file} is not valid JSON: ${err.message}`);
    }
  }
}

/** Braces outside comments and strings must balance, and every comment must close. */
function cssBalanceProblem(css) {
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) return "a comment is not closed";
      i = end + 1;
    } else if (c === '"' || c === "'") {
      const end = css.indexOf(c, i + 1);
      if (end < 0) return "a string is not closed";
      i = end;
    } else if (c === "{") depth++;
    else if (c === "}" && --depth < 0) return "a } has no {";
  }
  return depth === 0 ? null : `${depth} { not closed`;
}

function checkCss() {
  for (const file of ["styles.css", ...filesUnder("src", ".css")]) {
    const css = read(file);
    const problem = cssBalanceProblem(css);
    if (problem) problems.push(`${file}: ${problem}`);
    if (file.startsWith("src") && !css.trimStart().startsWith("/*")) problems.push(`${file} must start with a comment saying what it draws`);
  }
}

async function checkBuilt() {
  const stale = await staleFiles();
  if (stale.length) problems.push(`out of date: ${stale.join(", ")} (run npm run build)`);
}

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function checkVersions() {
  const version = JSON.parse(read("package.json")).version;
  const manifest = JSON.parse(read("manifest.json"));
  const versions = JSON.parse(read("versions.json"));
  const agree = (where, found) => {
    if (found !== version) problems.push(`${where} says ${found ?? "nothing"}, package.json says ${version}`);
  };
  agree("manifest.json", manifest.version);
  if (versions[version] !== manifest.minAppVersion) problems.push(`versions.json has no "${version}": "${manifest.minAppVersion}"`);
  const news = whatsNew();
  agree("CHANGELOG.md (newest heading)", news.version);
  agree("TESTING.md (newest heading)", read("TESTING.md").match(/^## (\d+\.\d+\.\d+) /m)?.[1]);
  const minor = version.split(".").slice(0, 2).join(".");
  const folders = fs.readdirSync(path.join(ROOT, "test-vault")).filter((f) => f.startsWith(`${minor} `));
  if (folders.length !== 1) problems.push(`test-vault needs exactly one folder named "${minor} <title>", found ${folders.length}`);
  // The commit and tag only exist once a version is finished; when HEAD is tagged they must agree too.
  const tags = (git("tag", "--points-at", "HEAD") ?? "").split("\n").filter((t) => /^\d+\.\d+\.\d+$/.test(t));
  if (tags.length) {
    agree("the git tag on HEAD", tags[0]);
    const subject = git("log", "-1", "--format=%s");
    if (subject !== `${version} ${news.title}`) problems.push(`commit message "${subject}" should be "${version} ${news.title}"`);
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  checkParses();
  checkJson();
  checkCss();
  await checkBuilt();
  checkVersions();
  if (problems.length) {
    console.error(`Lint found ${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log("Lint passed.");
}
