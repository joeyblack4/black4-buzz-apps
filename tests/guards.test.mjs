import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APPS, renderApp } from "../scripts/build.mjs";

const root = new URL("..", import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), "utf8");

describe("Shared Black 4 optional-plugin foundation guards", () => {
  for (const app of APPS) {
    it(`${app.name}: manifest declares zero manifest.host permissions`, () => {
      const manifest = JSON.parse(read(`plugins/${app.name}/manifest.json`));
      assert.equal(manifest.host, undefined, `${app.name} must ride Core's black4App bridge instead of declaring manifest.host`);
      assert.equal(manifest.apiVersion, 1);
      assert.match(manifest.id, /^ai\.black4\.[a-z0-9-]+$/);
    });

    it(`${app.name}: stamped plugin.js matches sources and respects ADR-023 (no desktop-only addTool/addInstructions)`, () => {
      const built = read(app.target);
      assert.equal(built, renderApp(app), `${app.target} is stale — run npm run build`);
      assert.doesNotMatch(built, /ctx\.agents\.addTool\s*\(/, "Agent tools must live in Black 4 MCP (ADR-023), not desktop plugin");
      assert.doesNotMatch(built, /ctx\.agents\.addInstructions\s*\(/, "Shared agent instructions must live in Black 4 MCP (ADR-023)");
      assert.doesNotMatch(built, /\blocalStorage\b/, "Durable app state must live in Platform Control, not localStorage");
    });

    it(`${app.name}: plugin contains zero hardcoded business IDs or hardcoded baseline snapshots`, () => {
      const built = read(app.target);
      assert.doesNotMatch(built, /\bbiz_[a-z0-9_]+\b/i, "No hardcoded business IDs in plugin bundle");
      assert.doesNotMatch(built, /\bconnection-[a-z0-9-]+-[a-z0-9-]+\b/i, "No hardcoded connection IDs in plugin bundle");
    });
  }
});
