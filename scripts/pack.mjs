#!/usr/bin/env node
// Packs a plugin into the exact stock Buzz installable JSON bundle (`{ manifest, code }`)
// + SHA-256 digest for `buzz://plugin-install?id=...&url=...&sha256=...`.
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
const code = readFileSync(pluginPath, "utf8");

// Exact stock Buzz plugin bundle envelope (`buzzodz plugin pack` format)
const bundle = { manifest, code };

const json = JSON.stringify(bundle);
const sha256 = createHash("sha256").update(json, "utf8").digest("hex");

mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, `${app.name}.json`);
writeFileSync(outFile, json, "utf8");
writeFileSync(join(outDir, `${app.name}.sha256`), `${sha256}  ${app.name}.json\n`, "utf8");

console.log(JSON.stringify({ app: app.name, id: manifest.id, file: outFile, sha256, bytes: Buffer.byteLength(json, "utf8") }, null, 2));
