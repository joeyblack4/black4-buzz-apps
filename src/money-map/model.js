// Pure Money Map model helpers: status normalization, universal mode filtering,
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
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "staged", label: "Staged" },
  { id: "attention", label: "Attention & Risks" },
  { id: "planned", label: "Planned" },
]);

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

/** Build structured plain-text reference for pasting to any local or cloud Black 4 agent. */
export function formatAgentRef(graph, node, child, toolName) {
  const target = child || node;
  const parts = [
    `businessId: ${graph.businessId}`,
    `nodeId: ${target.id}`,
  ];
  if (child && node?.id) parts.push(`parentId: ${node.id}`);
  if (target.externalId) parts.push(`externalId: ${target.externalId}`);
  if (node?.connectionId) parts.push(`connectionId: ${node.connectionId}`);
  parts.push(`status: ${normalizeStatus(target.status)}`);
  return `[Money Map · ${graph.businessName || graph.businessId}] ${target.title} (${toolName || target.tool}, ${parts.join(", ")})`;
}
