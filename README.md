# Black 4 Buzz Apps

Optional Black 4 plugins for [Buzz](https://github.com/block/buzz-app), sharing one foundation (`packages/black4-app-kit`) over Black 4 Core's `black4App` bridge.

## Plugins

| Plugin | ID | Description |
| --- | --- | --- |
| **Money Map** | `ai.black4.money-map` | Live interactive map of how any business's websites, forms, ads, CRM workflows, emails, reps, fulfillment, warehouse, and ERP connect — backed by Platform Control so humans, local agents, and cloud agents share one live source of truth. |

## Shared Architecture

- **Auth, Business Scope & MCP (`packages/black4-app-kit/bridge.js`):** Attaches to `ai.black4` Core's `black4App` service (`ctx.reflect.get("black4App")`). Automatically follows the active Buzz community's business and gives staff/multi-business users a 1-click business switcher.
- **Zero `manifest.host` permissions:** All API traffic rides Core's authenticated MCP session, enabling frictionless updates and `plugin_reload`.
- **Universal Tool Registry (`packages/black4-app-kit/tools.js`):** Inline SVG marks and palette tokens for Black 4 integrations plus a clean fallback for any custom tool.
- **Independent Releases (`scripts/pack.mjs` + `.github/workflows/release-plugin.yml`):** Each plugin builds, tests, and publishes its own stock Buzz JSON bundle + SHA-256 + `buzz://plugin-install` link without waiting on Black 4 Core releases.

## Development

```sh
npm run build   # Stamp packages/ + src/ into plugins/*/plugin.js
npm run check   # Verify fresh builds, JS syntax, guards, and unit tests
npm run pack -- money-map   # Emit dist/money-map.json + SHA-256
```
