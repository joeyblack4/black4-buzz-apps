// Pure Business Map model helpers: status normalization, universal mode filtering,
// dynamic tool counts, lineage walking, and agent reference formatting.

export const STATUS_META = Object.freeze({
  live: {
    label: "Live",
    dot: "#22C55E",
    bg: "rgba(34, 197, 94, 0.12)",
    fg: "var(--text-success, #16A34A)",
    border: "rgba(34, 197, 94, 0.3)",
  },
  staged: {
    label: "Staged · Draft",
    dot: "#7C6AFA",
    bg: "rgba(124, 106, 250, 0.13)",
    fg: "var(--text-categorical-purple, #6D5CE7)",
    border: "rgba(124, 106, 250, 0.32)",
  },
  attention: {
    label: "Needs Decision",
    dot: "#F59E0B",
    bg: "rgba(245, 158, 11, 0.14)",
    fg: "var(--text-warning, #B45309)",
    border: "rgba(245, 158, 11, 0.36)",
  },
  risk: {
    label: "Risk · Conflict",
    dot: "#EF4444",
    bg: "rgba(239, 68, 68, 0.13)",
    fg: "var(--text-danger, #DC2626)",
    border: "rgba(239, 68, 68, 0.34)",
  },
  retiring: {
    label: "Retiring",
    dot: "#F97316",
    bg: "rgba(249, 115, 22, 0.13)",
    fg: "#EA580C",
    border: "rgba(249, 115, 22, 0.32)",
  },
  planned: {
    label: "Planned",
    dot: "#94A3B8",
    bg: "var(--surface-inset, rgba(148,163,184,0.12))",
    fg: "var(--text-subtle, #64748B)",
    border: "var(--border-prominent, rgba(148,163,184,0.3))",
  },
});

export const MAP_MODES = Object.freeze([
  { id: "all", label: "Full Business" },
  { id: "attention", label: "Decisions" },
  { id: "planned", label: "We Can’t See Yet" },
  { id: "live", label: "Live" },
  { id: "staged", label: "Staged" },
]);

/** True when a node represents an unconnected tool or unseen data frontier ("We can't see this yet"). */
export function isFrontierNode(node) {
  if (!node) return false;
  const st = normalizeStatus(node.status);
  return (
    node.kind === "gap" ||
    st === "planned" ||
    node.connectionHealth === "disconnected" ||
    node.connectionHealth === "disabled"
  );
}

/** True when a node, child, or edge represents active commercial debt (risk, attention, or retiring). */
export function isDebtStatus(rawStatus) {
  const st = normalizeStatus(rawStatus);
  return st === "risk" || st === "attention" || st === "retiring";
}

/** Normalize any status string (including legacy aliases) into canonical status keys. */
export function normalizeStatus(raw) {
  const s = String(raw || "live").trim().toLowerCase();
  if (s === "draft") return "staged";
  if (s === "decision") return "attention";
  return STATUS_META[s] ? s : "live";
}

/** Check whether a node or child status belongs in the selected generic view mode. */
export function matchesMode(rawStatus, mode) {
  const status = normalizeStatus(rawStatus);
  if (mode === "all") return true;
  if (mode === "live") return status === "live" || status === "risk" || status === "retiring";
  if (mode === "staged") return status === "staged";
  if (mode === "attention") return status === "attention" || status === "risk" || status === "retiring";
  if (mode === "planned") return status === "planned";
  return true;
}

/** Filter nodes by mode, tool slug, and free-text search across node + child metadata. */
export function filterNodes(nodes, { mode = "all", toolFilter = "all", search = "" } = {}) {
  const q = String(search || "").trim().toLowerCase();
  return (Array.isArray(nodes) ? nodes : []).filter((n) => {
    const modeOk =
      matchesMode(n.status, mode) ||
      (n.children || []).some((c) => matchesMode(c.status, mode));
    if (!modeOk) return false;

    if (toolFilter && toolFilter !== "all") {
      const toolOk =
        n.tool === toolFilter ||
        (n.children || []).some((c) => c.tool === toolFilter);
      if (!toolOk) return false;
    }

    if (q) {
      const blob = [
        n.title,
        n.subtitle,
        n.tool,
        n.toolLabel,
        n.externalId,
        n.connectionId,
        n.summary,
        ...Object.values(n.attributes || {}),
        ...(n.children || []).map((c) => `${c.title || ""} ${c.externalId || ""} ${c.meta || ""} ${c.summary || ""}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

/** Resolve edge source/target node IDs across canonical (`fromNodeId`/`toNodeId`) and legacy (`from`/`to`) shapes. */
export function edgeFrom(edge) {
  return edge?.fromNodeId ?? edge?.from ?? null;
}

export function edgeTo(edge) {
  return edge?.toNodeId ?? edge?.to ?? null;
}

/** Return notes for a specific node or child ID across canonical array (`notes[]`) and map (`notes{}`) shapes. */
export function notesForTarget(notes, targetId) {
  if (!notes || !targetId) return [];
  if (Array.isArray(notes)) {
    return notes.filter((n) => n && n.nodeId === targetId);
  }
  return Array.isArray(notes[targetId]) ? notes[targetId] : [];
}

/** Filter edges to visible endpoints and active view mode. */
export function filterEdges(edges, visibleNodeIds, mode = "all") {
  return (Array.isArray(edges) ? edges : []).filter((e) => {
    const from = edgeFrom(e);
    const to = edgeTo(e);
    if (!from || !to || !visibleNodeIds.has(from) || !visibleNodeIds.has(to)) return false;
    const status = normalizeStatus(e.status);
    if (mode === "live") return status === "live" || status === "risk" || status === "retiring";
    if (mode === "staged") return status === "staged";
    if (mode === "attention") return status === "attention" || status === "risk" || status === "retiring";
    if (mode === "planned") return status === "planned";
    return true;
  });
}

/** Compute dynamic tool counts sorted descending so the filter strip adapts to each business's stack. */
export function buildToolCounts(nodes) {
  const map = new Map();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (n.tool) map.set(n.tool, (map.get(n.tool) || 0) + 1);
    for (const c of n.children || []) {
      if (c.tool && c.tool !== n.tool) {
        map.set(c.tool, (map.get(c.tool) || 0) + 1);
      }
    }
  }
  return [...map.entries()]
    .map(([toolId, count]) => ({ toolId, count }))
    .sort((a, b) => b.count - a.count || a.toolId.localeCompare(b.toolId));
}

/** Walk 1-hop upstream/downstream and expanded child targets to highlight connected lineage. */
export function collectLineage(activeFocusId, visibleNodes, visibleEdges, selected, expanded) {
  if (!activeFocusId) return null;
  const set = new Set([activeFocusId]);
  for (const e of visibleEdges) {
    const from = edgeFrom(e);
    const to = edgeTo(e);
    if (from === activeFocusId && to) set.add(to);
    if (to === activeFocusId && from) set.add(from);
  }
  const focusNodeObj = visibleNodes.find((n) => n.id === activeFocusId);
  if (focusNodeObj?.children?.length) {
    if (selected?.childId && selected.nodeId === activeFocusId) {
      const child = focusNodeObj.children.find((c) => c.id === selected.childId);
      for (const tid of child?.targetNodeIds || []) set.add(tid);
    } else if (expanded?.[activeFocusId]) {
      for (const child of focusNodeObj.children) {
        for (const tid of child.targetNodeIds || []) set.add(tid);
      }
    }
  }
  return set;
}

/** Summary header counts across any customer's map. */
export function summarizeGraph(graph) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const children = nodes.reduce((sum, n) => sum + (n.children?.length || 0), 0);
  const connected = nodes.filter(
    (n) =>
      n.connectionHealth === "healthy" ||
      n.connectionHealth === "connected" ||
      (n.connectionId && n.connectionHealth !== "disconnected" && n.connectionHealth !== "needs_reconnect" && n.connectionHealth !== "disabled")
  ).length;
  const attention = nodes.reduce((sum, n) => {
    const st = normalizeStatus(n.status);
    const childAlerts = (n.children || []).filter((c) => {
      const cs = normalizeStatus(c.status);
      return cs === "risk" || cs === "attention";
    }).length;
    if (st === "risk" || st === "attention") return sum + Math.max(1, childAlerts);
    return sum + childAlerts;
  }, 0);
  return { nodes: nodes.length, children, connected, attention };
}

/** Check whether a node matches a Spotlight mode (used to highlight in place without hiding the rest of the business). */
export function nodeMatchesSpotlight(node, mode) {
  if (!node || !mode || mode === "all") return true;
  if (mode === "planned") return isFrontierNode(node);
  if (mode === "attention") {
    return (
      isDebtStatus(node.status) ||
      (node.children || []).some((c) => isDebtStatus(c.status))
    );
  }
  return (
    matchesMode(node.status, mode) ||
    (node.children || []).some((c) => matchesMode(c.status, mode))
  );
}

/** Return Set of spotlighted node IDs when a Spotlight mode is active, or null for Full Business. */
export function spotlightNodeIds(nodes, mode) {
  if (!mode || mode === "all") return null;
  const set = new Set();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (nodeMatchesSpotlight(n, mode)) set.add(n.id);
  }
  return set;
}

/** Rank every commercial-debt item (risk, retiring, attention) across nodes, child items, and broken edges. */
export function collectCommercialDebt(graph) {
  const items = [];
  const rank = { risk: 0, retiring: 1, attention: 2 };
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  for (const n of nodes) {
    if (isDebtStatus(n.status)) {
      items.push({
        id: `node:${n.id}`,
        kind: "node",
        nodeId: n.id,
        childId: null,
        edgeId: null,
        status: normalizeStatus(n.status),
        title: n.title,
        subtitle: n.subtitle || n.summary || "",
        tool: n.tool,
        toolLabel: n.toolLabel,
      });
    }
    for (const c of n.children || []) {
      if (isDebtStatus(c.status)) {
        items.push({
          id: `child:${n.id}:${c.id}`,
          kind: "child",
          nodeId: n.id,
          childId: c.id,
          edgeId: null,
          status: normalizeStatus(c.status),
          title: c.title,
          subtitle: c.meta || c.summary || `Inside ${n.title}`,
          parentTitle: n.title,
          tool: c.tool || n.tool,
        });
      }
    }
  }

  for (const e of Array.isArray(graph?.edges) ? graph.edges : []) {
    if (isDebtStatus(e.status)) {
      const from = nodeById.get(edgeFrom(e));
      const to = nodeById.get(edgeTo(e));
      if (!from || !to) continue;
      items.push({
        id: `edge:${e.id}`,
        kind: "edge",
        nodeId: from.id,
        childId: null,
        edgeId: e.id,
        status: normalizeStatus(e.status),
        title: e.label || `${from.title} → ${to.title}`,
        subtitle: `${from.title} → ${to.title}`,
        tool: from.tool,
      });
    }
  }

  return items.sort(
    (a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || a.title.localeCompare(b.title)
  );
}

/** Illumination & frontier counts for the top-bar progress summary. */
export function summarizeFrontiers(graph) {
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  let frontiers = 0;
  for (const n of nodes) {
    if (isFrontierNode(n)) frontiers += 1;
  }
  const lit = Math.max(0, nodes.length - frontiers);
  const debt = collectCommercialDebt(graph).length;
  return { total: nodes.length, lit, frontiers, debt };
}

/** Build structured plain-text reference for pasting to any local or cloud Black 4 agent. */
export function formatAgentRef(graph, node, child, toolName) {
  const target = child || node;
  const parts = [
    `businessId: ${graph.businessId}`,
    `mapKey: ${graph.mapKey || "primary"}`,
    `nodeId: ${node.id}`,
    `revision: ${graph.revision ?? "unknown"}`,
  ];
  if (child && node?.id) parts.push(`childId: ${child.id}`);
  if (target.externalId) parts.push(`externalId: ${target.externalId}`);
  if (node?.connectionId) parts.push(`connectionId: ${node.connectionId}`);
  parts.push(`status: ${normalizeStatus(target.status)}`);
  return `[Business Map · ${graph.businessName || graph.businessId}] ${target.title} (${toolName || target.tool}, ${parts.join(", ")})`;
}

// A route is an ordered reading guide. Only an explicit edge establishes a handoff.
// Derive it from the current, permission-filtered response on every read.
export function mapRoutes(graph) {
  const routes = new Map();
  for (const node of graph?.nodes || []) {
    for (const [key, order] of Object.entries(node.attributes || {})) {
      if (!key.startsWith("Path / ") || !Number.isFinite(order)) continue;
      const label = key.slice(7).trim();
      if (!label) continue;
      if (!routes.has(label)) routes.set(label, []);
      routes.get(label).push({ node, order });
    }
  }
  return [...routes].map(([label, list]) => ({
    label, steps: list.sort((a,b) => a.order - b.order).map(s => s.node)
  })).sort((a,b) => b.steps.length - a.steps.length);
}

// Attach child flags and inbound exceptions to the decision at their destination.
// Use the parent id unless the operator explicitly grouped related causes.
export function mapDecisions(graph) {
  const nodes = new Map((graph?.nodes || []).map(n => [n.id,n]));
  const destinations = new Map((graph?.edges || []).map(e => [e.id,edgeTo(e)]));
  const groups = new Map();
  for (const item of collectCommercialDebt(graph)) {
    const node = nodes.get(item.edgeId ? destinations.get(item.edgeId) : item.nodeId);
    if (!node) continue;
    const decision = String(node.attributes?.Decision || "").trim();
    const id = decision ? "decision:" + decision : "object:" + node.id;
    if (!groups.has(id)) groups.set(id, {
      id, title: decision || node.title, status: item.status, members: new Map(),
      priority: Infinity, count: 0
    });
    const group = groups.get(id);
    group.members.set(node.id, node);
    group.count++;
    const priority = node.attributes?.Priority;
    if (Number.isFinite(priority)) group.priority = Math.min(group.priority, priority);
  }
  return [...groups.values()].sort((a,b) => a.priority - b.priority);
}

// Older maps and the current API use this default. Preserve all custom titles in storage.
export function mapDisplayTitle(title) {
  return title === "Money Map" ? "Business Map" : title;
}

/** Build a deduplicated, ordered list of available map views for a business (`primary` first). */
export function listAvailableMaps(graph) {
  const byKey = new Map();
  for (const item of Array.isArray(graph?.availableMaps) ? graph.availableMaps : []) {
    const key = typeof item?.mapKey === "string" ? item.mapKey.trim() : "";
    if (!key) continue;
    byKey.set(key, {
      mapKey: key,
      title: String(mapDisplayTitle(item.title) || key),
      revision: item.revision ?? null,
      updatedAt: item.updatedAt || null,
    });
  }
  const activeKey = typeof graph?.mapKey === "string" ? graph.mapKey.trim() : "";
  if (activeKey) {
    const prev = byKey.get(activeKey);
    byKey.set(activeKey, {
      mapKey: activeKey,
      title: String(mapDisplayTitle(graph.title) || prev?.title || activeKey),
      revision: graph.revision ?? prev?.revision ?? null,
      updatedAt: graph.updatedAt || prev?.updatedAt || null,
    });
  }
  const list = [...byKey.values()];
  list.sort((a, b) => {
    if (a.mapKey === "primary" && b.mapKey !== "primary") return -1;
    if (b.mapKey === "primary" && a.mapKey !== "primary") return 1;
    return 0;
  });
  return list;
}

/** Pick the best right-side mapKey for side-by-side compare mode. */
export function pickCompareMapKey(maps, leftMapKey, preferredRightKey = null) {
  const list = Array.isArray(maps) ? maps : [];
  if (list.length < 2) return null;
  if (
    preferredRightKey &&
    preferredRightKey !== leftMapKey &&
    list.some((m) => m.mapKey === preferredRightKey)
  ) {
    return preferredRightKey;
  }
  const other = list.find((m) => m.mapKey !== leftMapKey);
  return other ? other.mapKey : null;
}

const CROSS_REF_KEY_RE = /^(replaces|replaced by|counterpart|maps to|replaces id|replaced by id)$/i;

function collectNodeKeys(node) {
  const ids = new Set();
  const extIds = new Set();
  const connIds = new Set();
  const refs = new Set();
  if (!node) return { ids, extIds, connIds, refs };
  if (typeof node.id === "string" && node.id.trim()) ids.add(node.id.trim().toLowerCase());
  if (typeof node.externalId === "string" && node.externalId.trim()) extIds.add(node.externalId.trim().toLowerCase());
  if (typeof node.connectionId === "string" && node.connectionId.trim()) connIds.add(node.connectionId.trim().toLowerCase());
  for (const c of Array.isArray(node.children) ? node.children : []) {
    if (typeof c?.externalId === "string" && c.externalId.trim()) {
      extIds.add(c.externalId.trim().toLowerCase());
    }
  }
  for (const [k, v] of Object.entries(node.attributes || {})) {
    if (!CROSS_REF_KEY_RE.test(k) || v === null || v === undefined) continue;
    for (const token of String(v).split(/[,;|\s]+/)) {
      const clean = token.trim().toLowerCase();
      if (clean.length >= 2) refs.add(clean);
    }
  }
  return { ids, extIds, connIds, refs };
}

/** Find node IDs in `targetGraph` that correspond to `sourceNode` by ID, connectionId, externalId, or explicit cross-ref attribute. */
export function findRelatedNodeIds(sourceNode, targetGraph) {
  const matched = new Set();
  if (!sourceNode || !Array.isArray(targetGraph?.nodes)) return matched;
  const src = collectNodeKeys(sourceNode);
  const srcAll = new Set([...src.ids, ...src.extIds]);

  for (const cand of targetGraph.nodes) {
    if (!cand?.id) continue;
    const dst = collectNodeKeys(cand);
    const dstAll = new Set([...dst.ids, ...dst.extIds]);
    let hit = false;
    for (const id of src.ids) if (dst.ids.has(id)) { hit = true; break; }
    if (!hit) for (const cid of src.connIds) if (dst.connIds.has(cid)) { hit = true; break; }
    if (!hit) for (const eid of src.extIds) if (dst.extIds.has(eid)) { hit = true; break; }
    if (!hit) for (const r of src.refs) if (dstAll.has(r)) { hit = true; break; }
    if (!hit) for (const r of dst.refs) if (srcAll.has(r)) { hit = true; break; }
    if (hit) matched.add(cand.id);
  }
  return matched;
}
