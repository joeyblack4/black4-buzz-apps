// Offline compiler for reviewed, business-private plans. Never dispatches MCP calls.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";

function index(items) {
  const keys = new Map();
  for (const x of items) {
    if (!x.id?.trim() || keys.has(x.id)) throw Error("Missing or duplicate object ID");
    keys.set(x.id, x);
  }
  return keys;
}

export function planInspector(map, plan) {
  if (map.questions || !map.businessId || map.businessId !== plan.businessId || map.mapKey !== plan.mapKey ||
      !Number.isInteger(map.revision) || map.revision !== plan.expectedRevision ||
      !Array.isArray(map.availableConnections) || !Array.isArray(map.notes) ||
      !Array.isArray(map.nodes) || !Array.isArray(map.edges) || !Array.isArray(map.lanes)) {
    throw Error("Re-read the complete current map and reconcile the revision");
  }
  const nodes = index(structuredClone(map.nodes));
  const edges = index(structuredClone(map.edges));
  const lanes = index(map.lanes);
  if (!lanes.size || map.edges.some(e=>!nodes.has(e.fromNodeId) || !nodes.has(e.toNodeId))) {
    throw Error("Incomplete graph");
  }
  const accounts = new Map(map.availableConnections.map(c => [c.connectionId,c]));
  const before = index(map.nodes);
  for (const patch of index(plan.nodes || []).values()) {
    const old = nodes.get(patch.id);
    const next = { ...old, ...patch };
    if (patch.attributes) next.attributes = {...old?.attributes, ...patch.attributes};
    if (!lanes.has(next.laneId) || !next.title || !next.tool ||
        (old && (old.tool !== next.tool || old.connectionId !== next.connectionId))) {
      throw Error("Invalid step or changed account: " + patch.id);
    }
    if (next.connectionId && accounts.get(next.connectionId)?.connector !== next.tool) {
      throw Error("Account unavailable or wrong provider");
    }
    if (!old && !next.connectionId && next.kind !== "gap") throw Error("Bind a visible account");
    if (patch.children) {
      const children = index(old?.children || []);
      for (const child of index(patch.children).values()) {
        const prior = children.get(child.id);
        if (prior?.externalId && child.externalId && prior.externalId !== child.externalId) throw Error("Record identity changed");
        children.set(child.id, {...prior, ...child});
      }
      const ids = [...children.values()].map(c => c.externalId).filter(Boolean);
      if (new Set(ids).size !== ids.length) throw Error("Duplicate record identity: " + patch.id);
      next.children = [...children.values()];
    }
    nodes.set(next.id, next);
  }
  for (const e of index(plan.edges || []).values()) {
    const prior = edges.get(e.id);
    if (!nodes.has(e.fromNodeId) || !nodes.has(e.toNodeId) || !e.summary ||
        (prior && (prior.fromNodeId !== e.fromNodeId || prior.toNodeId !== e.toNodeId))) throw Error("Check link " + e.id);
    edges.set(e.id, {...prior, ...e});
  }
  for (const [name, ids] of Object.entries(plan.paths || {})) {
    if (!name.trim() || !ids.length || new Set(ids).size !== ids.length) throw Error("Invalid path");
    const key = "Path / " + name;
    for (const n of nodes.values()) if (n.attributes?.[key] != null) delete n.attributes[key];
    ids.forEach((id,i) => {
      const n = nodes.get(id);
      if (!n || (i && ![...edges.values()].some(e=>e.fromNodeId===ids[i-1] && e.toNodeId===id))) {
        throw Error("Missing step or handoff to " + id);
      }
      n.attributes = {...n.attributes, [key]: i+1};
    });
  }
  const changed = [...nodes.values()].filter(n=>!isDeepStrictEqual(n,before.get(n.id))).map(n=>n.id);
  const links = [...edges.values()].filter(e=>!isDeepStrictEqual(e,map.edges.find(x=>x.id===e.id))).map(e=>e.id);
  const title = plan.title || map.title;
  const write = changed.length || links.length || title !== map.title ? {
    businessId:map.businessId, mapKey:map.mapKey, expectedRevision:map.revision, action:"save_map",
    title, template:map.template, lanes:map.lanes, nodes:[...nodes.values()], edges:[...edges.values()]
  } : null;
  return {changed, links, write};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [snapshot,plan] = process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,"utf8")));
  const {request, response} = snapshot;
  if (!request?.businessId || request.businessId !== response?.businessId ||
      (request.mapKey ?? "primary") !== response.mapKey ||
      Object.keys(request).some(k=>k!=="businessId" && k!=="mapKey")) {
    throw Error("Supply the unfiltered get_money_map request and its response");
  }
  console.log(JSON.stringify(planInspector(response,plan)));
}
