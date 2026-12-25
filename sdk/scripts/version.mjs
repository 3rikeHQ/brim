// node scripts/version.mjs 1.2.3          sets the version of every published package
// node scripts/version.mjs --check 1.2.3  fails unless they all have it
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";

const check = process.argv[2] === "--check";
const version = process.argv[check ? 3 : 2];
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version ?? "")) {
  throw new Error("Give a version such as 1.2.3");
}

const packages = new URL("../packages/", import.meta.url);
const wrong = [];
for (const folder of readdirSync(packages)) {
  const file = new URL(`${folder}/package.json`, packages);
  const json = JSON.parse(readFileSync(file, "utf8"));
  if (json.private) continue;
  if (check) {
    if (json.version !== version) wrong.push(`${json.name} is ${json.version}`);
  } else {
    json.version = version;
    writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  }
}
if (wrong.length) throw new Error(`Expected ${version}: ${wrong.join(", ")}`);
