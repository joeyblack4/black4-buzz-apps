# Working in black4-buzz-apps

Status: current
Owner: Black 4 platform
Updated: 2026-12-18

This public repository holds **optional Black 4 Buzz plugins** (starting with **Money Map**, `ai.black4.money-map`) built on one shared foundation (`packages/black4-app-kit/`) so each optional app can iterate and release independently of Black 4 Core (`joeyblack4/black4-buzz`).

## Core Architectural Rules

1. **One auth and MCP door (ADR-015):** Optional plugins never implement OAuth or declare `manifest.host` permissions. They attach to Black 4 Core's `black4App` bridge (`ctx.reflect.get("black4App")`) via `packages/black4-app-kit/bridge.js`, inheriting the user's signed-in session, active community → business resolution, and Platform Control RBAC.
2. **Cloud and local agent parity (ADR-023):** Durable data, business permissions, and agent tools live in Black 4 MCP (`black4-retail-edge`), never only in browser `localStorage` or desktop `ctx.agents.addTool` / `ctx.agents.addInstructions`. Optional plugins are pure visual workspaces over Platform Control.
3. **Stack-agnostic across every customer (ADR-022):** Never hardcode customer names, emails, domains, or customer-specific workflows/tabs in this public repository. Use fictional businesses (e.g., "Meadowlark") in tests.
4. **Buzz-native light & dark themes:** Use Buzz's CSS tokens (`var(--surface-*)`, `var(--text-*)`, `var(--border-*)`, `var(--accent-9)`) so every screen fits Buzz in both light and dark mode.
5. **Single-file stamped bundles:** Edit source files under `packages/` and `src/<app>/`, then run `npm run build` so `plugins/<app>/plugin.js` stays in sync.

## Verification

```sh
npm run build
npm run check
```

Every commit carries a DCO sign-off (`git commit -s`).
