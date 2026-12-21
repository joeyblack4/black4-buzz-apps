# Black 4 Buzz Apps

Optional Black 4 plugins for [Buzz](https://github.com/block/buzz-app), sharing one foundation (`packages/black4-app-kit`) over Black 4 Core's `black4App` bridge.

## Plugins

| Plugin | ID | Description |
| --- | --- | --- |
| **Black 4 Business Map** | `ai.black4.money-map` | Follow a customer journey across your tools. See what information moves, who takes over at each step, and where a handoff needs attention. |

Open **Business Map** from the Buzz desktop sidebar after selecting your business in Black 4 Core. The plugin keeps the original Money Map ID so existing installations can update in place. Installing it does not grant access. An administrator must grant View or Edit for each person and business. Older Core versions call this permission **Money Map**.

### Reading a path

Use the path menu to follow the steps. Select an arrow to see a handoff or a question mark to inspect a gap. Scroll to move down the path, select a step to center it, or click the zoom percentage to fit the entire path. The saved date shows when someone updated the map. Check the evidence on a step for the date of the underlying observation.

View access covers all accessible maps and notes for that business, including staged views. Review those before granting access.

## Shared Architecture

- **Auth, Business Scope & MCP (`packages/black4-app-kit/bridge.js`):** Attaches to `ai.black4` Core's `black4App` service (`ctx.reflect.get("black4App")`). Requires bridge v2. Select the business in Core. Changing the active workspace resets the canvas, selection and drafts. The map checks the active grant on open, focus and every 30 seconds while visible. A failed check closes the map. New grants can require reconnecting Core. A compatible Core release must reach the device before this version of the plugin can display data.
- **Zero `manifest.host` permissions:** All API traffic rides Core's authenticated MCP session, enabling frictionless updates and `plugin_reload`.
- **Universal Tool Registry (`packages/black4-app-kit/tools.js`):** Inline SVG marks and palette tokens for Black 4 integrations plus a clean fallback for any custom tool.
- **Independent Releases (`scripts/pack.mjs` + `.github/workflows/release-plugin.yml`):** Each plugin builds, tests, and publishes its own stock Buzz JSON bundle + SHA-256 + `buzz://plugin-install` link without waiting on Black 4 Core releases.

## Development

```sh
npm ci
npm run build   # Stamp packages/ + src/ into plugins/*/plugin.js
npm run check   # Verify fresh builds, JS syntax, guards, and unit tests
npm run pack -- money-map   # Emit dist/money-map.json + SHA-256
CORE_PLUGIN=/path/to/black4-core.json npm run test:paired # Offline Chrome, fictional records
```

## Build and refresh a business path

Keep the plan and the map in private, business-scoped storage. Neither belongs in this repository. Start from an unfiltered `get_money_map` call for the active business and save its exact arguments and result as `{"request":{...},"response":{...}}`. Use the primary map. Never use a search result, a question list or a child read as a snapshot.

1. Identify the outcome, including offline steps. Match the source account ID for each step. Use verified transaction keys and check a counterexample before calling a link observed. Record gaps where input, payment or execution is unknown.
2. Draft a JSON plan with `businessId`, `mapKey`, `expectedRevision`, node patches, edges and named paths. A path is an ordered list of existing or proposed node IDs. Each consecutive pair needs an explicit directed edge with a summary. Use `kind: "gap"` and `status: "planned"` when the join is missing. The longest path opens first. All paths restores the full canvas.
3. Use flat node attributes for `Owner`, `Expected`, `Evidence basis`, `Checked`, `Missing`, `Next check`, `Baseline`, `Outcome`, `Job`, `Job ID` and `Short label`. A shared `Decision` groups flagged records and links. Smaller numeric `Priority` sorts first. Only label an observed source key as an external ID.
4. Run `node scripts/plan-inspector.mjs snapshot.json plan.json > preview.json` in a protected directory using the script's actual path. The script is offline. Review the changed IDs, links and proposed fields with the operator. Retain the previous snapshot for rollback. Omitted records and attributes are preserved. Explicit patches replace the corresponding fields.
5. After approval and with Edit access, pass the non-null `write` result to `update_money_map`. Never retry a conflict by merely changing the revision. Re-read, compare human edits, and reconcile. Read back the saved map, check notes and IDs, then confirm a second compilation proposes no write. Refresh in Buzz reads the stored map. A new investigation requires fresh source checks.
