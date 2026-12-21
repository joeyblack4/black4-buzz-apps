import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeStatus,
  matchesMode,
  isFrontierNode,
  isDebtStatus,
  spotlightNodeIds,
  collectCommercialDebt,
  summarizeFrontiers,
  filterNodes,
  filterEdges,
  buildToolCounts,
  collectLineage,
  summarizeGraph,
  formatAgentRef,
  notesForTarget,
} from "../src/money-map/model.js";
import { computeLayout, routeEdgeGeometry } from "../src/money-map/layout.js";
import { resolveToolSpec } from "../packages/black4-app-kit/tools.js";

describe("Business Map universal model & layout", () => {
  const sampleGraph = {
    businessId: "biz_meadowlark",
    businessName: "Meadowlark Goods",
    lanes: [
      { id: "demand", title: "Demand & Ads", subtitle: "Paid & organic", order: 0 },
      { id: "storefront", title: "Storefront", subtitle: "Ecommerce & checkout", order: 1 },
      { id: "erp", title: "Fulfillment & ERP", subtitle: "Orders & warehouse", order: 2 },
    ],
    nodes: [
      {
        id: "ads-google",
        laneId: "demand",
        order: 0,
        tool: "google-ads",
        title: "Google Shopping & Search",
        subtitle: "Primary acquisition",
        status: "live",
        connectionId: "conn_gads_1",
        connectionHealth: "healthy",
      },
      {
        id: "store-shopify",
        laneId: "storefront",
        order: 0,
        kind: "website",
        tool: "shopify",
        title: "meadowlarkgoods.example",
        subtitle: "Shopify Plus storefront",
        status: "live",
        connectionId: "conn_shop_1",
        connectionHealth: "healthy",
        children: [
          {
            id: "flow-checkout",
            tool: "shopify",
            title: "Checkout Webhook",
            status: "live",
            targetNodeIds: ["erp-acumatica"],
          },
          {
            id: "flow-draft-quiz",
            tool: "klaviyo",
            title: "Bundle Quiz Capture",
            status: "draft",
            targetNodeIds: ["erp-acumatica"],
          },
        ],
      },
      {
        id: "erp-acumatica",
        laneId: "erp",
        order: 0,
        tool: "acumatica",
        title: "Acumatica ERP",
        subtitle: "Order sync & invoicing",
        status: "risk",
        externalId: "ACU-42",
      },
      {
        id: "erp-sage-future",
        laneId: "erp",
        order: 1,
        tool: "custom-wms",
        title: "Regional WMS",
        subtitle: "Planned connection",
        status: "planned",
      },
    ],
    edges: [
      { id: "e1", fromNodeId: "ads-google", toNodeId: "store-shopify", label: "UTM", status: "live" },
      { id: "e2", fromNodeId: "store-shopify", toNodeId: "erp-acumatica", label: "Orders", status: "risk" },
    ],
    notes: [
      { id: "n1", nodeId: "erp-acumatica", author: "Alex", createdAt: "2026-12-19T00:00:00Z", text: "Sync lag observed" },
    ],
  };

  it("normalizes legacy draft/decision statuses and filters generic view modes", () => {
    assert.equal(normalizeStatus("draft"), "staged");
    assert.equal(normalizeStatus("decision"), "attention");
    assert.equal(matchesMode("draft", "staged"), true);
    assert.equal(matchesMode("risk", "attention"), true);
    assert.equal(matchesMode("planned", "planned"), true);
    assert.equal(matchesMode("planned", "live"), false);
  });

  it("dynamically builds tool counts and resolves both built-in and unknown provider slugs", () => {
    const counts = buildToolCounts(sampleGraph.nodes);
    assert.ok(counts.some((c) => c.toolId === "shopify" && c.count === 1));
    assert.ok(counts.some((c) => c.toolId === "klaviyo" && c.count === 1));
    assert.equal(resolveToolSpec("shopify").name, "Shopify");
    assert.equal(resolveToolSpec("google_analytics").id, "ga4");
    assert.equal(resolveToolSpec("custom-wms").name, "Custom Wms");
  });

  it("filters nodes, edges, computes data-driven swimlane layout, child ports, and lineage", () => {
    const stagedNodes = filterNodes(sampleGraph.nodes, { mode: "staged" });
    assert.deepEqual(stagedNodes.map((n) => n.id), ["store-shopify"]);

    const liveNodes = filterNodes(sampleGraph.nodes, { mode: "live" });
    const liveIds = new Set(liveNodes.map((n) => n.id));
    assert.equal(filterEdges(sampleGraph.edges, liveIds, "live").length, 2);

    const layout = computeLayout(sampleGraph.lanes, sampleGraph.nodes, { "store-shopify": true });
    assert.equal(layout.stageBoxes.length, 3);
    assert.ok(layout.positions.has("store-shopify"));
    assert.ok(layout.childPorts.has("flow-checkout"));

    const lineage = collectLineage("store-shopify", sampleGraph.nodes, sampleGraph.edges, { nodeId: "store-shopify", childId: null }, { "store-shopify": true });
    assert.ok(lineage.has("ads-google"));
    assert.ok(lineage.has("erp-acumatica"));

    const summary = summarizeGraph(sampleGraph);
    assert.deepEqual(summary, { nodes: 4, children: 2, connected: 2, attention: 1 });

    const ref = formatAgentRef(sampleGraph, sampleGraph.nodes[2], null, "Acumatica ERP");
    assert.match(ref, /businessId: biz_meadowlark/);
    assert.match(ref, /externalId: ACU-42/);
    assert.equal(notesForTarget(sampleGraph.notes, "erp-acumatica").length, 1);
  });

  it("identifies unseen frontiers, commercial debt queue, single-view spotlights, and smart edge routing", () => {
    assert.equal(isFrontierNode(sampleGraph.nodes[3]), true);
    assert.equal(isFrontierNode(sampleGraph.nodes[0]), false);
    assert.equal(isFrontierNode({ id: "x", status: "live", connectionHealth: "disconnected" }), true);
    assert.equal(isDebtStatus("risk"), true);
    assert.equal(isDebtStatus("decision"), true);
    assert.equal(isDebtStatus("live"), false);

    // Single-view spotlights highlight matching nodes without dropping the rest of the map
    assert.equal(spotlightNodeIds(sampleGraph.nodes, "all"), null);
    const debtSpot = spotlightNodeIds(sampleGraph.nodes, "attention");
    assert.deepEqual([...debtSpot], ["erp-acumatica"]);
    const frontierSpot = spotlightNodeIds(sampleGraph.nodes, "planned");
    assert.deepEqual([...frontierSpot], ["erp-sage-future"]);

    // Ranked commercial debt queue includes risk/attention edges, nodes, and nested children
    const debt = collectCommercialDebt(sampleGraph);
    assert.equal(debt.length, 2);
    assert.equal(debt[0].status, "risk");
    assert.ok(debt.some((d) => d.kind === "node" && d.nodeId === "erp-acumatica"));
    assert.ok(debt.some((d) => d.kind === "edge" && d.edgeId === "e2"));

    // Illumination frontier summary
    const frontiers = summarizeFrontiers(sampleGraph);
    assert.deepEqual(frontiers, { total: 4, lit: 3, frontiers: 1, debt: 2 });

    // Edge geometry routing handles adjacent columns, skip-row verticals, and backward loops
    const layout = computeLayout(sampleGraph.lanes, sampleGraph.nodes, {});
    const fromBox = layout.positions.get("ads-google");
    const toBox = layout.positions.get("store-shopify");
    const forward = routeEdgeGeometry(fromBox, toBox);
    assert.ok(forward.d.startsWith("M "));
    assert.ok(Number.isFinite(forward.labelX) && Number.isFinite(forward.labelY));

    const sameColTop = layout.positions.get("erp-acumatica");
    const sameColBot = layout.positions.get("erp-sage-future");
    const vertical = routeEdgeGeometry(sameColTop, sameColBot);
    assert.ok(vertical.d.startsWith("M "));

    const backward = routeEdgeGeometry(toBox, fromBox);
    assert.ok(backward.labelY > Math.max(fromBox.y, toBox.y));
  });
});

import { mapRoutes, mapDecisions } from "../src/money-map/model.js";

it("traces only visible steps and rolls up records by the operator's decision", () => {
  const nodes = [
    { id:"order", title:"Order", status:"risk", attributes:{"Path / Online":2, Decision:"Reconcile"},
      children:[{id:"line", status:"attention"}] },
    { id:"cart", title:"Checkout", status:"live", attributes:{"Path / Online":1, Decision:"Reconcile"} },
    { id:"offline", title:"Phone", status:"attention", attributes:{"Path / Phone":1, Priority:1} }
  ];
  const edges = [{id:"retry",fromNodeId:"order",toNodeId:"cart",status:"risk"}];
  assert.deepEqual(mapRoutes({nodes})[0].steps.map(n=>n.id), ["cart","order"]);
  const groups = mapDecisions({nodes,edges});
  assert.equal(groups.length,2);
  assert.equal(groups[0].title,"Phone");
  assert.equal(groups[1].count,3);
  assert.equal(groups[1].members.size,2);
  const restricted = {nodes:nodes.slice(1),edges};
  assert.equal(mapDecisions(restricted).length,1);
  assert.equal(mapRoutes(restricted)[0].steps.length,1);
  const ref = formatAgentRef({businessId:"example",revision:3},nodes[0],nodes[0].children[0],"Shop");
  assert.match(ref,/nodeId: order, revision: 3, childId: line/);
});

import { traceLayout, traceEdge } from "../src/money-map/layout.js";
it("keeps the next step connected on narrow and medium canvases", () => {
  const nodes = ["a","b","c","d"].map(id=>({id}));
  for (const [columns,expected] of [[1,["↓","↓","↓"]], [2,["→","↓","←"]]]) {
    const {positions} = traceLayout(nodes,{},columns);
    const boxes = nodes.map(n=>positions.get(n.id));
    assert.deepEqual(boxes.slice(1).map((box,i)=>traceEdge(boxes[i],box).arrow), expected);
  }
});

it("wraps a long path without crossing the prior row or losing expanded children", () => {
  const nodes = Array.from({length:8},(_,i)=>({id:String(i),children:[{id:"child-"+i}]}));
  const grid = traceLayout(nodes,{"2":true});
  const boxes = nodes.map(n=>grid.positions.get(n.id));
  assert.ok(grid.childPorts.get("child-2").y < boxes[3].y);
  assert.ok(boxes[3].y > boxes[2].y + boxes[2].h);
  assert.equal(traceEdge(boxes[2],boxes[3]).arrow,"↓");
  assert.equal(traceEdge(boxes[3],boxes[4]).arrow,"←");
  assert.equal(traceEdge(boxes[6],boxes[7]).arrow,"→");
});

import { listAvailableMaps, pickCompareMapKey, findRelatedNodeIds } from "../src/money-map/model.js";

describe("Business Map multi-view switcher & side-by-side compare helpers", () => {
  it("displays the old default as Business Map without rewriting custom titles or stored records", () => {
    const graph = { mapKey: "primary", title: "Money Map", availableMaps: [
      { mapKey: "other", title: "Money Map" },
      { mapKey: "custom", title: "Money Map for Finance" },
    ] };
    assert.deepEqual(listAvailableMaps(graph).map(m => m.title), ["Business Map", "Business Map", "Money Map for Finance"]);
    assert.equal(graph.title, "Money Map");
    assert.equal(graph.availableMaps[0].title, "Money Map");
  });

  it("lists availableMaps deduplicated with primary first and live title/revision winning", () => {
    const graph = {
      businessId: "biz_meadowlark",
      mapKey: "next-gen",
      title: "Meadowlark · Next Gen (Live)",
      revision: 6,
      availableMaps: [
        { mapKey: "next-gen", title: "Meadowlark · Next Gen (Stale)", revision: 5 },
        { mapKey: "primary", title: "Meadowlark · Live Ops", revision: 12 },
        { mapKey: "next-gen", title: "Duplicate", revision: 4 },
        { mapKey: "  " },
      ],
    };
    const maps = listAvailableMaps(graph);
    assert.deepEqual(
      maps.map((m) => [m.mapKey, m.title, m.revision]),
      [
        ["primary", "Meadowlark · Live Ops", 12],
        ["next-gen", "Meadowlark · Next Gen (Live)", 6],
      ]
    );
    assert.equal(pickCompareMapKey(maps, "primary"), "next-gen");
    assert.equal(pickCompareMapKey(maps, "next-gen"), "primary");
    assert.equal(pickCompareMapKey(maps, "primary", "primary"), "next-gen");
    assert.equal(pickCompareMapKey([maps[0]], "primary"), null);
  });

  it("matches counterpart nodes across maps by ID, connectionId, externalId, child externalId, or explicit cross-ref", () => {
    const rightGraph = {
      nodes: [
        { id: "shared-crm", tool: "hubspot", title: "Shared CRM", connectionId: "conn_crm_1" },
        { id: "v2-router", tool: "hubspot", title: "V2 Router", externalId: "WF-900", attributes: { Replaces: "legacy-router" } },
        { id: "v2-retire", tool: "hubspot", title: "Cutover list", children: [{ id: "c1", externalId: "WF-OLD-7" }] },
        { id: "unrelated", tool: "slack", title: "Alerts", externalId: "SL-1" },
      ],
    };

    // Match by connectionId
    assert.deepEqual(
      [...findRelatedNodeIds({ id: "crm-live", connectionId: "conn_crm_1" }, rightGraph)],
      ["shared-crm"]
    );
    // Match by opposite side's Replaces attribute
    assert.deepEqual(
      [...findRelatedNodeIds({ id: "legacy-router", externalId: "WF-100" }, rightGraph)],
      ["v2-router"]
    );
    // Match by child externalId
    assert.deepEqual(
      [...findRelatedNodeIds({ id: "old-bug", externalId: "WF-OLD-7" }, rightGraph)],
      ["v2-retire"]
    );
    // No match
    assert.deepEqual(
      [...findRelatedNodeIds({ id: "other", externalId: "NONE" }, rightGraph)],
      []
    );
  });
});
