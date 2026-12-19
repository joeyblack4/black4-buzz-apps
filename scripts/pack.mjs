#!/usr/bin/env node
// Packs a plugin into a stock Buzz installable JSON bundle + SHA-256 digest.
// Usage: node scripts/pack.mjs <app-name> [--out-dir dist]

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APPS } from "./build.mjs";

const args = process.argv.slice(2);
const appName = args.find((a) => !a.startsWith("-")) || "money-map";
const outIdx = args.indexOf("--out-dir");
const outDir = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : "dist";

const app = APPS.find((a) => a.name === appName);
if (!app) {
  console.error(`Unknown app "${appName}". Available: ${APPS.map((a) => a.name).join(", ")}`);
  process.exit(1);
}

const root = new URL("..", import.meta.url);
const manifestPath = new URL(`plugins/${app.name}/manifest.json`, root);
const pluginPath = new URL(`plugins/${app.name}/plugin.js`, root);

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const pluginJs = readFileSync(pluginPath, "utf8");

const bundle = {
  format: "buzz-plugin-bundle/v1",
  id: manifest.id,
  manifest,
  files: {
    "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
    "plugin.js": pluginJs,
  },
};

const json = JSON.stringify(bundle, null, 2) + "\n";
const sha256 = createHash("sha256").update(json, "utf8").digest("hex");

mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, `${app.name}.json`);
writeFileSync(outFile, json, "utf8");
writeFileSync(join(outDir, `${app.name}.sha256`), `${sha256}  ${app.name}.json\n`, "utf8");

console.log(JSON.stringify({ app: app.name, id: manifest.id, file: outFile, sha256, bytes: Buffer.byteLength(json, "utf8") }, null, 2));
