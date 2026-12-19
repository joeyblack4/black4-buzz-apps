// Shared client for Black 4 Core's `black4App` sibling-plugin bridge.
// Every optional Black 4 Buzz plugin uses this module to inherit Core auth,
// active community -> business resolution, scoped Platform Control MCP calls,
// and workspace deep-links without declaring manifest.host permissions.

const EMPTY_BRIDGE_SNAPSHOT = Object.freeze({
  status: "missing-core",
  account: null,
  businesses: Object.freeze([]),
  activeBusinessId: null,
  activeBusinessName: null,
  origin: null,
  viewerKey: null,
});

/**
 * Pure controller that manages attaching/detaching to Core's `black4App`
 * service across Core hot-reloads and exposing a stable snapshot for
 * React's `useSyncExternalStore`.
 */
export function createBlack4AppClient(ctx, { pluginId, version = 1 }) {
  let provider = null;
  let handle = null;
  let offHandle = null;
  let offReflect = null;
  let offService = null;
  let stopped = false;
  let cachedState = null;
  let visit = 0;
  const listeners = new Set();

  const lookup = (name) => {
    try {
      return ctx?.reflect?.get?.(name) ?? null;
    } catch {
      return null;
    }
  };

  const emit = () => {
    visit++;
    cachedState = null;
    for (const fn of listeners) {
      try {
        fn();
      } catch {
        // isolate subscriber errors
      }
    }
  };

  const detach = () => {
    try {
      offHandle?.();
    } catch {}
    offHandle = null;
    try {
      handle?.dispose?.();
    } catch {}
    handle = null;
  };

  const connect = () => {
    if (stopped) return;
    const next = lookup("black4App");
    if (next === provider) return;
    provider = next;
    detach();
    if (provider && typeof provider.attach === "function") {
      try {
        handle = provider.attach({ pluginId, version });
        if (typeof handle?.subscribe === "function") {
          offHandle = handle.subscribe(() => emit());
        }
      } catch {
        handle = null;
      }
    }
    emit();
  };

  connect();
  // Buzz publishes service additions and removals on the Cordis context.
  offService = ctx.on?.("internal/service", name => {
    if (name === "black4App") connect();
  });
  if (typeof ctx?.reflect?.subscribe === "function") {
    try {
      offReflect = ctx.reflect.subscribe((name) => {
        if (!name || name === "black4App") connect();
      });
    } catch {
      offReflect = null;
    }
  }

  function getSnapshot() {
    if (cachedState) return cachedState;
    if (!handle) {
      cachedState = Object.freeze({
        hasCore: Boolean(provider),
        incompatible: Boolean(provider),
        active: false,
        SignInPrompt: null,
        ...EMPTY_BRIDGE_SNAPSHOT,
      });
      return cachedState;
    }
    let raw;
    try {
      raw = handle.snapshot?.() ?? EMPTY_BRIDGE_SNAPSHOT;
    } catch {
      raw = EMPTY_BRIDGE_SNAPSHOT;
    }
    const active = (() => {
      try {
        return Boolean(handle.active?.());
      } catch {
        return false;
      }
    })();
    cachedState = Object.freeze({
      hasCore: true,
      visit,
      supportsAccessCheck: typeof handle.checkMoneyMapAccess === "function",
      moneyMapAccess: raw.moneyMapAccess ?? null,
      active,
      SignInPrompt: handle.SignInPrompt ?? null,
      status: raw.status ?? "starting",
      account: raw.account ?? null,
      businesses: Array.isArray(raw.businesses) ? raw.businesses : EMPTY_BRIDGE_SNAPSHOT.businesses,
      activeBusinessId: raw.activeBusinessId ?? null,
      activeBusinessName: raw.activeBusinessName ?? null,
      origin: raw.origin ?? null,
      viewerKey: raw.viewerKey ?? null,
    });
    return cachedState;
  }

  return Object.freeze({
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot,
    async checkMoneyMapAccess(snapshot) {
      if (snapshot !== getSnapshot() || !snapshot.active || !snapshot.supportsAccessCheck) return null;
      const access = await handle.checkMoneyMapAccess();
      if (snapshot !== getSnapshot() || !snapshot.activeBusinessId) return null;
      return access === "edit" || access === "view" ? access : null;
    },
    async call(toolName, args = {}) {
      if (!handle || !handle.active?.()) {
        throw Object.assign(new Error("Sign in to Black 4 Core to continue."), { code: "offline" });
      }
      return handle.call(toolName, args);
    },
    openWorkspace(params = {}) {
      try {
        return Boolean(handle?.openWorkspace?.(params));
      } catch {
        return false;
      }
    },
    dispose() {
      stopped = true;
      try {
        offReflect?.();
      } catch {}
      offReflect = null;
      offService?.();
      offService = null;
      detach();
      provider = null;
      cachedState = null;
      listeners.clear();
    },
  });
}

/**
 * Resolves which businessId an optional plugin should display right now:
 * 1. Explicit manual override (if still in the user's allowed businesses list),
 * 2. Active Buzz community's mapped business (`activeBusinessId`),
 * 3. First available business when the user has access to at least one.
 */
export function resolvePluginBusiness(snapshot, manualBusinessId) {
  const list = Array.isArray(snapshot?.businesses) ? snapshot.businesses : [];
  if (manualBusinessId) {
    const picked = list.find((b) => b.businessId === manualBusinessId);
    if (picked) return { businessId: picked.businessId, businessName: picked.name || picked.businessId };
  }
  if (snapshot?.activeBusinessId) {
    const matched = list.find((b) => b.businessId === snapshot.activeBusinessId);
    return {
      businessId: snapshot.activeBusinessId,
      businessName: matched?.name || snapshot.activeBusinessName || snapshot.activeBusinessId,
    };
  }
  if (list.length > 0) {
    return { businessId: list[0].businessId, businessName: list[0].name || list[0].businessId };
  }
  return { businessId: null, businessName: null };
}
