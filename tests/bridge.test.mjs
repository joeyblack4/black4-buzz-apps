import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createBlack4AppClient, resolvePluginBusiness } from "../packages/black4-app-kit/bridge.js";

describe("createBlack4AppClient (shared optional-plugin foundation)", () => {
  it("reports missing-core cleanly when Core black4App service is absent", async () => {
    const client = createBlack4AppClient({ reflect: { get: () => null } }, { pluginId: "ai.black4.money-map" });
    const snap = client.getSnapshot();
    assert.equal(snap.hasCore, false);
    assert.equal(snap.active, false);
    assert.equal(snap.status, "missing-core");
    await assert.rejects(() => client.call("get_money_map", { businessId: "biz_1" }), /Sign in to Black 4 Core/);
    client.dispose();
  });

  it("attaches dynamically when black4App appears later via reflect.subscribe and caches snapshots", async () => {
    let reflectListener = null;
    let bridgeListener = null;
    let provider = null;
    let disposed = false;
    let state = {
      status: "connected",
      account: { kind: "staff", email: "dev@example.com", name: "Alex" },
      businesses: [
        { businessId: "biz_alpha", name: "Meadowlark Supply" },
        { businessId: "biz_beta", name: "Cedar Ridge" },
      ],
      activeBusinessId: "biz_beta",
      activeBusinessName: "Cedar Ridge",
      origin: "https://cedar.communities.buzz.xyz",
      viewerKey: "abc123",
    };

    const ctx = {
      reflect: {
        get: (name) => (name === "black4App" ? provider : null),
        subscribe: (fn) => {
          reflectListener = fn;
          return () => { reflectListener = null; };
        },
      },
    };

    const client = createBlack4AppClient(ctx, { pluginId: "ai.black4.money-map", version: 1 });
    let notifications = 0;
    client.subscribe(() => { notifications += 1; });
    assert.equal(client.getSnapshot().hasCore, false);

    provider = {
      attach({ pluginId }) {
        assert.equal(pluginId, "ai.black4.money-map");
        return {
          active: () => state.status === "connected",
          snapshot: () => state,
          subscribe: (fn) => {
            bridgeListener = fn;
            return () => { bridgeListener = null; };
          },
          call: async (name, args) => ({ ok: true, name, args }),
          openWorkspace: (p) => p.tab === "tools",
          dispose: () => { disposed = true; },
        };
      },
    };

    reflectListener("black4App");
    assert.equal(notifications, 1);

    const s1 = client.getSnapshot();
    const s2 = client.getSnapshot();
    assert.equal(s1, s2, "getSnapshot must return a stable reference for useSyncExternalStore");
    assert.equal(s1.hasCore, true);
    assert.equal(s1.active, true);
    assert.equal(s1.activeBusinessId, "biz_beta");

    const res = await client.call("get_money_map", { businessId: "biz_beta" });
    assert.deepEqual(res, { ok: true, name: "get_money_map", args: { businessId: "biz_beta" } });
    assert.equal(client.openWorkspace({ businessId: "biz_beta", tab: "tools" }), true);

    state = { ...state, activeBusinessId: "biz_alpha", activeBusinessName: "Meadowlark Supply" };
    bridgeListener();
    assert.equal(notifications, 2);
    assert.equal(client.getSnapshot().activeBusinessId, "biz_alpha");

    client.dispose();
    assert.equal(disposed, true);
  });
});

describe("resolvePluginBusiness", () => {
  const snap = {
    businesses: [
      { businessId: "biz_1", name: "Meadowlark" },
      { businessId: "biz_2", name: "Oakwood" },
    ],
    activeBusinessId: "biz_2",
    activeBusinessName: "Oakwood",
  };

  it("prefers manual override when permitted, otherwise active community business, otherwise first business", () => {
    assert.deepEqual(resolvePluginBusiness(snap, "biz_1"), { businessId: "biz_1", businessName: "Meadowlark" });
    assert.deepEqual(resolvePluginBusiness(snap, "biz_unknown"), { businessId: "biz_2", businessName: "Oakwood" });
    assert.deepEqual(resolvePluginBusiness(snap, null), { businessId: "biz_2", businessName: "Oakwood" });
    assert.deepEqual(resolvePluginBusiness({ businesses: snap.businesses, activeBusinessId: null }, null), {
      businessId: "biz_1",
      businessName: "Meadowlark",
    });
  });
});
