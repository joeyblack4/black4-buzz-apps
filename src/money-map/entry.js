// Money Map (ai.black4.money-map) — Entry Point & Workspace Canvas
// Shared optional Black 4 Buzz plugin over Core's `black4App` bridge.

export const inject = ["react", "pages", "relay"];

const PLUGIN_ID = "ai.black4.money-map";

export function apply(ctx) {
  const React = ctx.react;
  const h = React.createElement;
  const { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } = React;

  // Inject scoped CSS cleanly and remove on plugin unload/reload
  ctx.effect(() => {
    if (typeof document === "undefined") return () => {};
    const style = document.createElement("style");
    style.setAttribute("data-money-map", "1");
    style.textContent = MONEY_MAP_CSS;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  });

  // Shared Black 4 Core bridge client (handles auth, business resolution, scoped MCP calls)
  const appClient = createBlack4AppClient(ctx, { pluginId: PLUGIN_ID, version: 2 });
  ctx.effect(() => () => appClient.dispose());

  // -------------------------------------------------------------------------
  // UI Building Blocks
  // -------------------------------------------------------------------------
  function SvgIcon({ paths, size = 14, color = "currentColor", strokeWidth = 1.9 }) {
    return h(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: color,
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        style: { flexShrink: 0, display: "block" },
      },
      ...(Array.isArray(paths) ? paths : [paths]).map((d, i) => h("path", { key: i, d }))
    );
  }

  function ToolBadge({ toolId, small = false }) {
    const t = resolveToolSpec(toolId);
    const radius = t.shape === "circle" ? "999px" : t.shape === "squircle" ? "7px" : small ? "5px" : "7px";
    return h(
      "span",
      {
        className: small ? "mm-tool-badge mm-tool-badge-sm" : "mm-tool-badge",
        title: t.name,
        style: {
          background: t.tint,
          borderColor: t.border,
          borderRadius: radius,
        },
      },
      h(SvgIcon, { paths: t.paths, size: small ? 11 : 14, color: t.color, strokeWidth: 2 })
    );
  }

  function StatusPill({ status, compact = false }) {
    const key = normalizeStatus(status);
    const m = STATUS_META[key] || STATUS_META.live;
    return h(
      "span",
      {
        className: "mm-status-pill",
        style: { background: m.bg, color: m.fg, borderColor: m.border },
      },
      h("span", { className: "mm-status-dot", style: { background: m.dot } }),
      compact ? m.label.split(" · ")[0] : m.label
    );
  }

  // -------------------------------------------------------------------------
  // Main Money Map Workspace Component
  // -------------------------------------------------------------------------
  function MoneyMapPage() {
    const bridge = useSyncExternalStore(
      appClient.subscribe,
      appClient.getSnapshot,
      appClient.getSnapshot
    );

    // Guard States (Shared Black 4 App Foundation)
    // -----------------------------------------------------------------------
    if (!bridge.hasCore) {
      return h(
        "div",
        { className: "mm-root" },
        h(
          "div",
          { className: "mm-state-shell" },
          h(
            "div",
            { className: "mm-state-card" },
            h("div", { className: "mm-title" }, "Black 4 Core required"),
            h(
              "div",
              { className: "mm-sub", style: { whiteSpace: "normal", lineHeight: 1.45 } },
              "Money Map shares sign-in, business context, and live connections with Black 4 Core. Install or update Black 4 Core (with the black4App bridge) and reload."
            )
          )
        )
      );
    }

    if (bridge.incompatible || !bridge.supportsAccessCheck) {
      return message("Update Black 4 Core", "This map requires a newer Black 4 Core. Update it before opening the map.");
    }
    if (!bridge.active) {
      return h(
        "div",
        { className: "mm-root" },
        h(
          "div",
          { className: "mm-state-shell" },
          h(
            "div",
            { className: "mm-state-card" },
            h("div", { className: "mm-title" }, "Sign in to Black 4"),
            h(
              "div",
              { className: "mm-sub", style: { whiteSpace: "normal", lineHeight: 1.45 } },
              bridge.status === "starting"
                ? "Connecting to Black 4…"
                : "Sign in through Black 4 Core to view and collaborate on your business's live Money Map."
            ),
            bridge.SignInPrompt ? h(bridge.SignInPrompt) : null
          )
        )
      );
    }

    if (!bridge.activeBusinessId || !bridge.moneyMapAccess) {
      return message("Map access required", "Select a business with Money Map access in Black 4 Core. If you just received access, reconnect Core.");
    }
    // Remount even on a same-business account change or an A → B → A switch.
    return h(GrantedVisit, { key: bridge.visit, bridge });
  }

  function message(title, text, retry) {
    return h("div", { className: "mm-root" },
      h("div", { className: "mm-state-shell" }, h("div", { className: "mm-state-card" },
        h("div", { className: "mm-title" }, title), h("p", null, text),
        retry && h("button", { type: "button", className: "mm-btn", onClick: retry }, "Retry"))));
  }

  function GrantedVisit({ bridge }) {
    const [access, setAccess] = useState("checking");
    const [attempt, retry] = useState(0);
    const blocked = useRef(false);
    const deny = useCallback(() => {
      blocked.current = true;
      setAccess(null);
    }, []);
    useEffect(() => {
      let alive = true;
      let pending = false;
      let deadline;
      async function verify() {
        if (!alive || blocked.current || pending || document.hidden) return;
        pending = true;
        // A stalled request must retire the graph even if the network never returns.
        deadline = setTimeout(() => { if (alive) deny(); }, 10000);
        let value;
        try { value = await appClient.checkMoneyMapAccess(bridge); } catch {}
        clearTimeout(deadline);
        pending = false;
        if (!alive || blocked.current) return;
        if (!value) deny();
        else if (!document.hidden) setAccess(value);
      }
      function resume() {
        if (!alive || blocked.current) return;
        setAccess("checking");
        void verify();
      }
      void verify();
      const timer = setInterval(verify, 30000);
      document.addEventListener("visibilitychange", resume);
      window.addEventListener("focus", verify);
      return () => {
        alive = false;
        clearTimeout(deadline);
        clearInterval(timer);
        document.removeEventListener("visibilitychange", resume);
        window.removeEventListener("focus", verify);
      };
    }, [attempt, bridge, deny]);
    if (access === "checking") return message("Checking map access…", "");
    if (!access) return message("Map unavailable", "Check access in Black 4 Core and try again.", () => {
      blocked.current = false;
      setAccess("checking");
      retry(value => value + 1);
    });
    return h(MapCanvas, { key: access, bridge, canEdit: access === "edit", deny });
  }

  function MapCanvas({ bridge, canEdit, deny }) {
    const businessId = bridge.activeBusinessId;
    const businessName = bridge.activeBusinessName;
    const mapKey = "primary";
    const [graph, setGraph] = useState(null);
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [savingNote, setSavingNote] = useState(false);
    const [notice, setNotice] = useState(null);

    const [mode, setMode] = useState("all");
    const [path, setPath] = useState(null);
    const [toolFilter, setToolFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState(null);
    const [selectedEdgeId, setSelectedEdgeId] = useState(null);
    const [debtQueueOpen, setDebtQueueOpen] = useState(false);
    const [userFocused, setUserFocused] = useState(false);
    const [hoveredNodeId, setHoveredNodeId] = useState(null);
    const [inspectorTab, setInspectorTab] = useState("overview");
    const [draftNote, setDraftNote] = useState("");
    const [copiedId, setCopiedId] = useState(null);
    const [expanded, setExpanded] = useState({});

    const viewportRef = useRef(null);
    const [cam, setCam] = useState({ x: 24, y: 20, scale: 0.78 });
    const [panning, setPanning] = useState(false);
    const panOriginRef = useRef(null);
    const fitBusinessRef = useRef(null);
    const loadSeqRef = useRef(0);

    const loadMap = useCallback(
      async (targetBusinessId = businessId, targetMapKey = mapKey, { preserveSelection = false } = {}) => {
        if (appClient.getSnapshot() !== bridge || !targetBusinessId) return;
        const seq = ++loadSeqRef.current;
        setLoading(true);
        try {
          const response = await appClient.call("get_money_map", {
            businessId: targetBusinessId,
            mapKey: targetMapKey,
          });
          const data = response?.data ?? response;
          if (seq !== loadSeqRef.current) return;
          if (appClient.getSnapshot() !== bridge) return;
          if (data?.businessId !== businessId || data?.mapKey !== mapKey || !Array.isArray(data.nodes)) {
            deny();
            return;
          }
          setGraph(data);
          if (!preserveSelection) {
            const initExp = {};
            for (const n of data.nodes || []) {
              if (n.defaultExpanded) initExp[n.id] = true;
            }
            setExpanded(initExp);
            const start = mapRoutes(data)[0];
            setPath(start?.label || null);
            const first = start?.steps[0] || data.nodes[0];
            setSelected(first ? { nodeId: first.id, childId: null } : null);
            setSelectedEdgeId(null);
            setDebtQueueOpen(false);
            setUserFocused(false);
            setToolFilter("all");
            setMode("all");
            setSearch("");
            setInspectorTab("overview");
            fitBusinessRef.current = null;
          }
        } catch (err) {
          deny();
        } finally {
          if (seq === loadSeqRef.current) setLoading(false);
        }
      },
      [bridge, businessId, mapKey, deny]
    );

    useEffect(() => {
      void loadMap(businessId, mapKey);
      return () => { ++loadSeqRef.current; };
    }, [businessId, mapKey, loadMap]);

    useEffect(() => setDraftNote(""), [selected?.nodeId, selected?.childId]);
    const routes = useMemo(() => mapRoutes(graph), [graph]);
    const route = routes.find(r => r.label === path);
    const clearScope = () => {
      setPath(null);
      setSearch("");
      setToolFilter("all");
    };
    // Single-view canvas: keep the full business visible and spotlight by mode instead of hiding nodes.
    // Tool filter and search still narrow the canvas when explicitly used.
    const visibleNodes = useMemo(
      () => filterNodes(route?.steps || graph?.nodes, { mode: "all", toolFilter, search }),
      [graph?.nodes, route, toolFilter, search]
    );

    const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

    const visibleEdges = useMemo(
      () => filterEdges(graph?.edges, visibleNodeIds, "all"),
      [graph?.edges, visibleNodeIds]
    );

    const spotlightIds = useMemo(
      () => spotlightNodeIds(visibleNodes, mode),
      [visibleNodes, mode]
    );

    const debtItems = useMemo(() => mapDecisions(graph), [graph]);
    const frontierSummary = useMemo(() => summarizeFrontiers(graph), [graph]);

    const layout = useMemo(
      () => route ? traceLayout(visibleNodes, expanded) : computeLayout(graph?.lanes?.filter(l => visibleNodes.some(n => n.laneId === l.id)), visibleNodes, expanded),
      [graph?.lanes, visibleNodes, expanded, route]
    );

    const fitToView = useCallback(() => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) return;
      const pad = 36;
      const sx = (rect.width - pad * 2) / Math.max(layout.worldW, 600);
      const sy = (rect.height - pad * 2) / Math.max(layout.worldH, 400);
      const scale = Math.max(0.42, Math.min(0.95, Math.min(sx, sy)));
      const x = Math.max(18, (rect.width - layout.worldW * scale) / 2);
      const y = Math.max(14, (rect.height - layout.worldH * scale) / 2);
      setCam({ x, y, scale });
    }, [layout.worldW, layout.worldH]);

    useEffect(() => {
      const key = graph ? JSON.stringify([graph.businessId, graph.mapKey, path, search, toolFilter]) : null;
      if (key && fitBusinessRef.current !== key && viewportRef.current) {
        fitBusinessRef.current = key;
        const id = requestAnimationFrame(() => fitToView());
        return () => cancelAnimationFrame(id);
      }
    }, [graph, fitToView, path, search, toolFilter]);

    const focusNode = useCallback(
      (nodeId, childId = null) => {
        const box = layout.positions.get(nodeId);
        if (!box) clearScope();
        const el = viewportRef.current;
        setSelected({ nodeId, childId });
        setSelectedEdgeId(null);
        setDebtQueueOpen(false);
        setUserFocused(true);
        setInspectorTab("overview");
        if (box && el) {
          const rect = el.getBoundingClientRect();
          const targetScale = Math.max(cam.scale, 0.86);
          const cx = box.x + box.w / 2;
          const cy = box.y + Math.min(box.h, 240) / 2;
          setCam({
            scale: targetScale,
            x: rect.width / 2 - cx * targetScale,
            y: rect.height / 2 - cy * targetScale,
          });
        }
      },
      [layout.positions, cam.scale]
    );

    const focusEdge = useCallback(
      (edgeId) => {
        const edge = (graph?.edges || []).find((e) => e.id === edgeId);
        setSelectedEdgeId(edgeId);
        setSelected(null);
        setDebtQueueOpen(false);
        if (!edge) return;
        const fromBox = layout.positions.get(edgeFrom(edge));
        const toBox = layout.positions.get(edgeTo(edge));
        const el = viewportRef.current;
        if (fromBox && toBox && el) {
          const rect = el.getBoundingClientRect();
          const targetScale = Math.max(cam.scale, 0.82);
          const cx = (fromBox.x + fromBox.w / 2 + toBox.x + toBox.w / 2) / 2;
          const cy = (fromBox.y + toBox.y) / 2 + 64;
          setCam({
            scale: targetScale,
            x: rect.width / 2 - cx * targetScale,
            y: rect.height / 2 - cy * targetScale,
          });
        }
      },
      [graph?.edges, layout.positions, cam.scale]
    );

    const activeFocusId = hoveredNodeId || (userFocused ? selected?.nodeId : null) || null;
    const connectedIds = useMemo(
      () => collectLineage(activeFocusId, visibleNodes, visibleEdges, userFocused ? selected : null, expanded),
      [activeFocusId, visibleNodes, visibleEdges, userFocused, selected, expanded]
    );

    // Pan & zoom handlers
    const onPointerDownCanvas = (e) => {
      if (e.button !== 0) return;
      if (e.target.closest(".mm-node, .mm-edge-pill, .mm-hud-bottom")) return;
      setPanning(true);
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const onPointerMoveCanvas = (e) => {
      if (!panning || !panOriginRef.current) return;
      const dx = e.clientX - panOriginRef.current.sx;
      const dy = e.clientY - panOriginRef.current.sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) panOriginRef.current.moved = true;
      setCam((prev) => ({ ...prev, x: panOriginRef.current.cx + dx, y: panOriginRef.current.cy + dy }));
    };

    const onPointerUpCanvas = () => {
      const wasClick = panning && panOriginRef.current && !panOriginRef.current.moved;
      setPanning(false);
      panOriginRef.current = null;
      if (wasClick) {
        setUserFocused(false);
        setSelectedEdgeId(null);
      }
    };

    const onWheelCanvas = (e) => {
      e.preventDefault();
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.09 : 0.92;
        setCam((prev) => {
          const nextScale = Math.max(0.35, Math.min(1.8, prev.scale * factor));
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            x: mx - (mx - prev.x) * ratio,
            y: my - (my - prev.y) * ratio,
          };
        });
      } else {
        setCam((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };

    const zoomBy = (factor) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mx = rect.width / 2;
      const my = rect.height / 2;
      setCam((prev) => {
        const nextScale = Math.max(0.35, Math.min(1.8, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: mx - (mx - prev.x) * ratio,
          y: my - (my - prev.y) * ratio,
        };
      });
    };

    const toggleExpand = (nodeId, force) => {
      setExpanded((prev) => ({ ...prev, [nodeId]: force !== undefined ? force : !prev[nodeId] }));
    };

    const allExpandableIds = useMemo(
      () => (graph?.nodes || []).filter((n) => (n.children || []).length > 0).map((n) => n.id),
      [graph?.nodes]
    );
    const anyCollapsed = allExpandableIds.some((id) => !expanded[id]);

    const toggleExpandAll = () => {
      const next = {};
      for (const id of allExpandableIds) next[id] = anyCollapsed;
      setExpanded(next);
    };

    const handleSyncConnections = async () => {
      if (!canEdit || !graph || appClient.getSnapshot() !== bridge || !businessId || syncing) return;
      setSyncing(true);
      setNotice(null);
      try {
        const res = await appClient.call("update_money_map", {
          businessId,
          mapKey,
          action: "sync_connections",
          expectedRevision: graph.revision,
        });
        setNotice(res?.summary || "Synced live Black 4 connections.");
        await loadMap(businessId, mapKey, { preserveSelection: true });
      } catch (err) {
        deny();
      } finally {
        setSyncing(false);
      }
    };

    const handleAddNote = async () => {
      const text = draftNote.trim();
      const targetId = selected?.nodeId;
      if (!canEdit || appClient.getSnapshot() !== bridge || !text || !targetId || !businessId || savingNote) return;
      setSavingNote(true);
      try {
        await appClient.call("update_money_map", {
          businessId,
          mapKey,
          action: "add_note",
          nodeId: targetId,
          expectedRevision: graph.revision,
          noteText: selectedChild ? `[${selectedChild.id}] ${text}` : text,
        });
        setDraftNote("");
        await loadMap(businessId, mapKey, { preserveSelection: true });
      } catch (err) {
        deny();
      } finally {
        setSavingNote(false);
      }
    };

    const copyAgentRef = (node, child) => {
      if (!graph) return;
      const target = child || node;
      const spec = resolveToolSpec(target.tool);
      const refText = formatAgentRef(graph, node, child, spec.name);
      try {
        navigator.clipboard?.writeText(refText);
      } catch {
        // clipboard unavailable
      }
      setCopiedId(target.id);
      setTimeout(() => setCopiedId((curr) => (curr === target.id ? null : curr)), 1500);
    };

    const counts = useMemo(() => summarizeGraph(graph), [graph]);
    const toolEntries = useMemo(() => buildToolCounts(graph?.nodes), [graph?.nodes]);

    const selectedNode = useMemo(
      () => (graph?.nodes || []).find((n) => n.id === selected?.nodeId) || null,
      [graph?.nodes, selected]
    );
    const selectedChild = useMemo(() => {
      if (!selectedNode || !selected?.childId) return null;
      return (selectedNode.children || []).find((c) => c.id === selected.childId) || null;
    }, [selectedNode, selected]);

    // -----------------------------------------------------------------------
    // SVG Edges & Child Wires
    // -----------------------------------------------------------------------
    const childWireElements = [];
    for (const node of visibleNodes) {
      if (!expanded[node.id] || !node.children?.length) continue;
      for (const child of node.children) {
        if (!Array.isArray(child.targetNodeIds)) continue;
        const port = layout.childPorts.get(child.id);
        if (!port) continue;
        for (const tid of child.targetNodeIds) {
          const targetBox = layout.positions.get(tid);
          if (!targetBox) continue;
          const isActive =
            selected?.childId === child.id ||
            (selected?.nodeId === node.id && !selected?.childId) ||
            hoveredNodeId === node.id ||
            hoveredNodeId === tid;
          const st = normalizeStatus(child.status);
          const stroke = (STATUS_META[st] || STATUS_META.staged).dot;
          childWireElements.push(
            h("path", {
              key: `cw-${child.id}-${tid}`,
              d: bezierPath(port.xOut, port.y, targetBox.x, targetBox.y + 42),
              fill: "none",
              stroke,
              strokeWidth: isActive ? 2 : 1.15,
              strokeOpacity: isActive ? 0.92 : connectedIds ? 0.08 : 0.34,
              strokeDasharray: st === "live" ? undefined : "5 4",
              className: isActive && st !== "live" ? "mm-edge-flow" : undefined,
            })
          );
        }
      }
    }

    const edgePathElements = [];
    const edgePillElements = [];
    for (const edge of visibleEdges) {
      const fromId = edgeFrom(edge);
      const toId = edgeTo(edge);
      const fromBox = layout.positions.get(fromId);
      const toBox = layout.positions.get(toId);
      if (!fromBox || !toBox) continue;
      const fromNode = visibleNodes.find((n) => n.id === fromId);
      const toNode = visibleNodes.find((n) => n.id === toId);
      const coveredByChild =
        expanded[fromId] &&
        (fromNode?.children || []).some((c) => (c.targetNodeIds || []).includes(toId));
      if (coveredByChild) continue;

      if (route && toBox.step !== fromBox.step+1) continue;
      const geo = route ? traceEdge(fromBox, toBox) : routeEdgeGeometry(fromBox, toBox);
      const st = normalizeStatus(edge.status);
      const isFrontierEdge = edge.kind === "gap" || st === "planned" || isFrontierNode(toNode);
      const isSelectedEdge = selectedEdgeId === edge.id;
      const isActive =
        isSelectedEdge ||
        Boolean(activeFocusId && (fromId === activeFocusId || toId === activeFocusId));
      const spotlightHit =
        !spotlightIds ||
        (mode === "attention" ? isDebtStatus(edge.status) : false) ||
        (mode === "planned" ? isFrontierEdge : false) ||
        (spotlightIds.has(fromId) && spotlightIds.has(toId));
      const dimmed =
        Boolean(activeFocusId && !isActive && !isSelectedEdge) ||
        Boolean(spotlightIds && !spotlightHit && !isSelectedEdge);
      const stroke = isFrontierEdge ? STATUS_META.planned.dot : (STATUS_META[st] || STATUS_META.live).dot;

      edgePathElements.push(
        h(
          "g",
          {
            key: edge.id,
            className: "mm-edge-pill",
            onClick: (ev) => {
              ev.stopPropagation();
              setSelectedEdgeId(edge.id);
              setSelected(null);
              setDebtQueueOpen(false);
            },
          },
          h("path", {
            d: geo.d,
            fill: "none",
            stroke: "transparent",
            strokeWidth: 14,
          }),
          h("path", {
            d: geo.d,
            fill: "none",
            stroke,
            strokeWidth: isSelectedEdge ? 3 : isActive ? 2.4 : st === "risk" ? 2.1 : 1.6,
            strokeOpacity: dimmed ? 0.12 : isSelectedEdge ? 1 : isActive ? 0.95 : 0.62,
            strokeDasharray: isFrontierEdge || st === "staged" || st === "planned" || st === "attention" ? "6 4" : undefined,
            className: isActive ? "mm-edge-flow" : undefined,
          }),
          h("circle", {
            cx: geo.endX - 2,
            cy: geo.endY,
            r: isActive ? 3.6 : 2.6,
            fill: stroke,
            fillOpacity: dimmed ? 0.14 : isActive ? 1 : 0.72,
          })
        )
      );

      const showPill = Boolean(
        edge.label && (isActive || isSelectedEdge || isDebtStatus(edge.status) || isFrontierEdge || cam.scale >= 0.72)
      );
      if (showPill || route) {
        const pillText = route ? (isFrontierEdge ? "?" : geo.arrow) : edge.label.length > 26 ? `${edge.label.slice(0, 25)}…` : edge.label;
        const pillW = route ? 25 : Math.min(184, Math.max(54, pillText.length * 6.2 + 18));
        edgePillElements.push(
          h(
            "g",
            {
              key: `pill-${edge.id}`,
              className: "mm-edge-pill",
              transform: `translate(${geo.labelX}, ${geo.labelY})`,
              opacity: dimmed ? 0.12 : 1,
              onClick: (ev) => {
                ev.stopPropagation();
                setSelectedEdgeId(edge.id);
                setSelected(null);
                setDebtQueueOpen(false);
              },
            },
            h("rect", {
              x: -pillW / 2,
              y: -10,
              width: pillW,
              height: 20,
              rx: 10,
              fill: "var(--surface-panel, #ffffff)",
              stroke: isSelectedEdge ? "var(--accent-9, #5f55fa)" : stroke,
              strokeOpacity: isSelectedEdge ? 1 : 0.55,
              strokeWidth: isSelectedEdge ? 1.8 : 1,
              strokeDasharray: isFrontierEdge ? "3 2" : undefined,
            }),
            h(
              "text",
              {
                x: 0,
                y: 3.5,
                textAnchor: "middle",
                fontSize: route ? 14 : 10,
                fontWeight: st === "risk" ? 600 : 500,
                fill: st === "risk" ? "var(--text-danger, #dc2626)" : "var(--text-standard, #18181b)",
              },
              pillText
            )
          )
        );
      }
    }

    // -----------------------------------------------------------------------
    // Generic Data-Driven Inspector Drawer (Debt Queue, Edge, Frontier, Node)
    // -----------------------------------------------------------------------
    function openCore(tab, item) {
      if (appClient.getSnapshot() !== bridge) return deny();
      if (!appClient.openWorkspace({ businessId, tab, item })) {
        setNotice("This Core version or account cannot open that section. Check the selected business and access in Core.");
      }
    }

    function evidence(node) {
      const attrs = node?.attributes || {};
      const fields = ["Owner", "Expected", "Evidence basis", "Checked", "Missing", "Next check", "Job", "Baseline", "Outcome"];
      const source = graph.availableConnections?.find(c => c.connectionId === node?.connectionId);
      return h("div", { className: "mm-evidence" },
        fields.filter(k => attrs[k]).map(k => h("div", { key: k },
          h("strong", null, k), h("span", null, String(attrs[k])))),
        source && h("div", null, h("strong", null, "Account"),
          h("span", null, [source.displayName, source.health, source.accessLevel?.replaceAll("_"," ")].filter(Boolean).join(" · "))),
        h("div", { className: "mm-jumps" },
          h("button", { type: "button", className: "mm-btn", onClick: () => openCore("tools", node.connectionId) }, "Tools"),
          h("button", { type: "button", className: "mm-btn", onClick: () => openCore("data") }, "Data health"),
          attrs["Job ID"] && h("button", { type: "button", className: "mm-btn", onClick: () => openCore("jobs", attrs["Job ID"]) }, "Jobs")));
    }

    function renderInspector() {
      if (!graph) return null;

      if (debtQueueOpen) {
        return h(
          "aside",
          { className: "mm-inspector", "aria-label": "Commercial debt queue" },
          h(
            "div",
            { className: "mm-insp-head" },
            h(
              "div",
              { className: "mm-insp-top" },
              h(
                "div",
                null,
                h("div", { style: { fontSize: 11, color: "var(--text-danger, #dc2626)", fontWeight: 600 } }, "DECISIONS"),
                h("div", { style: { fontSize: 15, fontWeight: 500, color: "var(--text-standard)", marginTop: 2 } }, `${debtItems.length} questions to investigate`)
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "mm-btn mm-btn-icon",
                  title: "Close debt queue",
                  "aria-label": "Close debt queue",
                  onClick: () => setDebtQueueOpen(false),
                },
                h(SvgIcon, { paths: ["M18 6l-12 12", "M6 6l12 12"], size: 14 })
              )
            )
          ),
          h(
            "div",
            { className: "mm-insp-body" },
            debtItems.length === 0
              ? h(
                  "div",
                  { style: { fontSize: 13, color: "var(--text-subtle)", lineHeight: 1.5 } },
                  "No commercial debt flagged on this map yet. Run a Commercial Debt audit session with an agent to log dead-end forms, unused workflows, redundant tools, or attribution leaks."
                )
              : h(
                  "div",
                  { style: { display: "flex", flexDirection: "column", gap: 8 } },
                  debtItems.map(item => h("section", { key: item.id, className: "mm-decision" },
                    h("strong", null, item.title),
                    h("small", null, `${item.count} flag${item.count === 1 ? "" : "s"} · ${item.members.size} linked card${item.members.size === 1 ? "" : "s"}`),
                    [...item.members.values()].map(node => h("button", {
                      key: node.id, type: "button", className: "mm-debt-card",
                      "data-status": item.status, onClick: () => focusNode(node.id)
                    }, node.title, h("small", null, node.subtitle)))))
                )
          )
        );
      }

      if (selectedEdgeId) {
        const edge = (graph.edges || []).find((e) => e.id === selectedEdgeId);
        if (!edge) return null;
        const fromNode = (graph.nodes || []).find((n) => n.id === edgeFrom(edge));
        const toNode = (graph.nodes || []).find((n) => n.id === edgeTo(edge));
        const isGapEdge = edge.kind === "gap" || normalizeStatus(edge.status) === "planned" || isFrontierNode(toNode);
        return h(
          "aside",
          { className: "mm-inspector", "aria-label": "Handoff inspector" },
          h(
            "div",
            { className: "mm-insp-head" },
            h(
              "div",
              { className: "mm-insp-top" },
              h(
                "div",
                { style: { minWidth: 0 } },
                h("div", { style: { fontSize: 11, color: "var(--text-metadata)" } }, isGapEdge ? "UNCONNECTED HANDOFF" : `FLOW · ${(edge.kind || "LINK").toUpperCase()}`),
                h("div", { style: { fontSize: 15, fontWeight: 500, color: "var(--text-standard)", lineHeight: 1.25, marginTop: 2 } }, edge.label || `${fromNode?.title || "?"} → ${toNode?.title || "?"}`)
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "mm-btn mm-btn-icon",
                  title: "Close inspector",
                  "aria-label": "Close inspector",
                  onClick: () => setSelectedEdgeId(null),
                },
                h(SvgIcon, { paths: ["M18 6l-12 12", "M6 6l12 12"], size: 14 })
              )
            ),
            h(StatusPill, { status: edge.status })
          ),
          h(
            "div",
            { className: "mm-insp-body" },
            isGapEdge
              ? h(
                  "div",
                  { className: "mm-frontier-callout" },
                  h("strong", null, "We can’t see across this handoff yet. "),
                  edge.summary || `Records stop at ${fromNode?.title || "this border"} until ${toNode?.title || "the next system"} is connected.`
                )
              : h(
                  "p",
                  { style: { margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--text-standard)" } },
                  edge.summary || `Recorded link from ${fromNode?.title || "source"} to ${toNode?.title || "destination"}.`
                ),
            h(
              "div",
              null,
              toNode && h("div", null,
                h("div", { className: "mm-insp-section-title" }, "Receiving step"),
                evidence(toNode)),
              h("div", { className: "mm-insp-section-title" }, "Endpoints"),
              h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: 6 } },
                fromNode &&
                  h(
                    "button",
                    { type: "button", className: "mm-link-chip", onClick: () => focusNode(fromNode.id) },
                    h(ToolBadge, { toolId: fromNode.tool, small: true }),
                    h("span", null, `From: ${fromNode.title}`)
                  ),
                toNode &&
                  h(
                    "button",
                    { type: "button", className: "mm-link-chip", onClick: () => focusNode(toNode.id) },
                    h(ToolBadge, { toolId: toNode.tool, small: true }),
                    h("span", null, `To: ${toNode.title}`)
                  )
              )
            )
          )
        );
      }

      if (!selectedNode) return null;
      const target = selectedChild || selectedNode;
      const targetId = target.id;
      const notes = selectedChild
        ? [...notesForTarget(graph.notes, targetId), ...notesForTarget(graph.notes, selectedNode.id)
            .filter(n => n.text?.startsWith(`[${targetId}] `))]
        : notesForTarget(graph.notes, targetId);
      const upstream = (graph.edges || [])
        .filter((e) => edgeTo(e) === selectedNode.id)
        .map((e) => ({ edge: e, node: (graph.nodes || []).find((n) => n.id === edgeFrom(e)) }))
        .filter((x) => x.node);
      const downstream = (graph.edges || [])
        .filter((e) => edgeFrom(e) === selectedNode.id)
        .map((e) => ({ edge: e, node: (graph.nodes || []).find((n) => n.id === edgeTo(e)) }))
        .filter((x) => x.node);

      const hasChildren = Boolean(selectedNode.children?.length && !selectedChild);
      const attrEntries = Object.entries(target.attributes || {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
      const hasAttributes = attrEntries.length > 0;
      const targetTool = resolveToolSpec(target.tool || selectedNode.tool);
      const isPlanned = isFrontierNode(selectedChild ? target : selectedNode);

      return h(
        "aside",
        { className: "mm-inspector", "aria-label": "Object inspector" },
        h(
          "div",
          { className: "mm-insp-head" },
          h(
            "div",
            { className: "mm-insp-top" },
            h(
              "div",
              { style: { display: "flex", alignItems: "center", gap: 9, minWidth: 0 } },
              h(ToolBadge, { toolId: target.tool || selectedNode.tool }),
              h(
                "div",
                { style: { minWidth: 0 } },
                selectedChild
                  ? h(
                      "button",
                      {
                        type: "button",
                        onClick: () => setSelected({ nodeId: selectedNode.id, childId: null }),
                        style: {
                          appearance: "none",
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          marginBottom: 2,
                          fontSize: 11,
                          color: "var(--text-metadata)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        },
                      },
                      `← ${selectedNode.title}`
                    )
                  : h(
                      "div",
                      { style: { fontSize: 11, color: "var(--text-metadata)" } },
                      selectedNode.toolLabel || targetTool.name
                    ),
                h(
                  "div",
                  { style: { fontSize: 15, fontWeight: 500, color: "var(--text-standard)", lineHeight: 1.25 } },
                  target.title
                )
              )
            ),
            h(
              "button",
              {
                type: "button",
                className: "mm-btn mm-btn-icon",
                title: "Close inspector",
                "aria-label": "Close inspector",
                onClick: () => {
                  setSelected(null);
                  setUserFocused(false);
                },
              },
              h(SvgIcon, { paths: ["M18 6l-12 12", "M6 6l12 12"], size: 14 })
            )
          ),
          h(
            "div",
            { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } },
            h(StatusPill, { status: target.status }),
            h(
              "div",
              { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } },
              h(
                "button",
                {
                  type: "button",
                  className: "mm-btn",
                  onClick: () => copyAgentRef(selectedNode, selectedChild),
                  title: "Copy structured object reference for any local or cloud agent",
                },
                h(SvgIcon, {
                  paths:
                    copiedId === target.id
                      ? "M5 12l5 5l10-10"
                      : [
                          "M7 7m0 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z",
                          "M4 16V6a2 2 0 0 1 2-2h10",
                        ],
                  size: 12,
                }),
                copiedId === target.id ? "Copied" : "Copy for agent"
              ),
              target.url && /^https?:\/\//i.test(target.url)
                ? h(
                    "a",
                    {
                      href: target.url,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      className: "mm-btn",
                      style: { textDecoration: "none" },
                    },
                    "Open",
                    h(SvgIcon, { paths: ["M11 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5", "M10 14L20 4", "M15 4h5v5"], size: 11 })
                  )
                : null
            )
          ),
          h(
            "div",
            { className: "mm-seg", style: { alignSelf: "flex-start" } },
            h(
              "button",
              {
                type: "button",
                className: "mm-seg-btn",
                "data-active": inspectorTab === "overview",
                onClick: () => setInspectorTab("overview"),
              },
              "Overview"
            ),
            hasChildren
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "mm-seg-btn",
                    "data-active": inspectorTab === "items",
                    onClick: () => setInspectorTab("items"),
                  },
                  `${selectedNode.children.length} ${selectedNode.expandableLabel || "Items"}`
                )
              : null,
            hasAttributes
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "mm-seg-btn",
                    "data-active": inspectorTab === "attributes",
                    onClick: () => setInspectorTab("attributes"),
                  },
                  `Details (${attrEntries.length})`
                )
              : null,
            h(
              "button",
              {
                type: "button",
                className: "mm-seg-btn",
                "data-active": inspectorTab === "notes",
                onClick: () => setInspectorTab("notes"),
              },
              `Notes (${notes.length})`
            )
          )
        ),

        h(
          "div",
          { className: "mm-insp-body" },
          inspectorTab === "overview" &&
            h(
              React.Fragment,
              null,
              isPlanned
                ? h(
                    "div",
                    { className: "mm-frontier-callout" },
                    h("strong", null, "We can’t see this yet. "),
                    target.summary || selectedNode.subtitle || "Connect this tool or data source in Black 4 to illuminate this part of the business automatically."
                  )
                : h(
                    "p",
                    { style: { margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--text-standard)" } },
                    target.summary || selectedNode.subtitle || "No description recorded yet."
                  ),
              !selectedChild && evidence(selectedNode),
              h(
                "div",
                null,
                h("div", { className: "mm-insp-section-title" }, "System object"),
                h(
                  "div",
                  { className: "mm-insp-group" },
                  h(
                    "div",
                    { className: "mm-insp-row" },
                    h("span", { className: "mm-insp-key" }, "Lives in"),
                    h(
                      "span",
                      { className: "mm-insp-val", style: { display: "inline-flex", alignItems: "center", gap: 6 } },
                      h(ToolBadge, { toolId: target.tool || selectedNode.tool, small: true }),
                      targetTool.name
                    )
                  ),
                  target.externalId
                    ? h(
                        "div",
                        { className: "mm-insp-row" },
                        h("span", { className: "mm-insp-key" }, "Object ID"),
                        h("span", { className: "mm-insp-val", style: { fontFamily: "var(--font-system-mono)", fontSize: 11.5 } }, target.externalId)
                      )
                    : null,
                  !selectedChild
                    ? h(
                        "div",
                        { className: "mm-insp-row" },
                        h("span", { className: "mm-insp-key" }, "Integration"),
                        h(
                          "span",
                          { className: "mm-insp-val" },
                          selectedNode.connectionStatus ||
                            (selectedNode.connectionHealth === "healthy" || selectedNode.connectionHealth === "connected"
                              ? "Connected via Black 4"
                              : selectedNode.connectionHealth === "warning" || selectedNode.connectionHealth === "needs_reconnect"
                              ? "Needs attention / reconnect"
                              : selectedNode.connectionHealth === "disconnected" || selectedNode.connectionHealth === "disabled"
                              ? "Disconnected"
                              : isPlanned
                              ? "Not connected — connect tool to inspect"
                              : "Mapped in Platform Control")
                        )
                      )
                    : null,
                  selectedNode.verifiedAt && !selectedChild
                    ? h(
                        "div",
                        { className: "mm-insp-row" },
                        h("span", { className: "mm-insp-key" }, "Last verified"),
                        h("span", { className: "mm-insp-val" }, `${selectedNode.verifiedAt.slice(0, 16).replace("T", " ")}${selectedNode.verifiedBy ? ` · ${selectedNode.verifiedBy}` : ""}`)
                      )
                    : null,
                  ...(selectedChild
                    ? [
                        h(
                          "div",
                          { key: "parent", className: "mm-insp-row" },
                          h("span", { className: "mm-insp-key" }, "Nested in"),
                          h("span", { className: "mm-insp-val" }, selectedNode.title)
                        ),
                      ]
                    : (selectedNode.metrics || []).map((m) =>
                        h(
                          "div",
                          { key: m.label, className: "mm-insp-row" },
                          h("span", { className: "mm-insp-key" }, m.label),
                          h("span", { className: "mm-insp-val" }, m.value)
                        )
                      ))
                )
              ),
              selectedChild?.fields?.length
                ? h(
                    "div",
                    null,
                    h("div", { className: "mm-insp-section-title" }, `Fields (${selectedChild.fields.length})`),
                    h(
                      "div",
                      { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                      selectedChild.fields.map((f) =>
                        h("span", { key: f, className: "mm-mono-chip", style: { maxWidth: "none" } }, f)
                      )
                    )
                  )
                : null,
              hasChildren
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "mm-btn",
                      style: { alignSelf: "flex-start" },
                      onClick: () => toggleExpand(selectedNode.id),
                    },
                    expanded[selectedNode.id]
                      ? `Collapse ${selectedNode.children.length} ${selectedNode.expandableLabel || "items"} on map`
                      : `Expand ${selectedNode.children.length} ${selectedNode.expandableLabel || "items"} on map`
                  )
                : null,
              (upstream.length > 0 || downstream.length > 0) &&
                h(
                  "div",
                  null,
                  h("div", { className: "mm-insp-section-title" }, "Connected flow"),
                  upstream.length > 0 &&
                    h(
                      "div",
                      { style: { marginBottom: 10 } },
                      h("div", { style: { fontSize: 11, color: "var(--text-metadata)", marginBottom: 5 } }, "Receives from"),
                      h(
                        "div",
                        { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                        upstream.map(({ edge, node }) =>
                          h(
                            "button",
                            {
                              key: edge.id,
                              type: "button",
                              className: "mm-link-chip",
                              onClick: () => focusNode(node.id),
                            },
                            h(ToolBadge, { toolId: node.tool, small: true }),
                            h("span", null, node.title),
                            edge.label ? h("span", { style: { color: "var(--text-metadata)", fontSize: 10.5 } }, `· ${edge.label}`) : null
                          )
                        )
                      )
                    ),
                  downstream.length > 0 &&
                    h(
                      "div",
                      null,
                      h("div", { style: { fontSize: 11, color: "var(--text-metadata)", marginBottom: 5 } }, "Feeds into"),
                      h(
                        "div",
                        { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                        downstream.map(({ edge, node }) =>
                          h(
                            "button",
                            {
                              key: edge.id,
                              type: "button",
                              className: "mm-link-chip",
                              onClick: () => focusNode(node.id),
                            },
                            h(ToolBadge, { toolId: node.tool, small: true }),
                            h("span", null, node.title),
                            edge.label ? h("span", { style: { color: "var(--text-metadata)", fontSize: 10.5 } }, `· ${edge.label}`) : null
                          )
                        )
                      )
                    )
                )
            ),

          inspectorTab === "items" &&
            hasChildren &&
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 8 } },
              selectedNode.children.map((c) =>
                h(
                  "div",
                  {
                    key: c.id,
                    className: "mm-child-row",
                    onClick: () => {
                      toggleExpand(selectedNode.id, true);
                      setSelected({ nodeId: selectedNode.id, childId: c.id });
                      setInspectorTab("overview");
                    },
                  },
                  h(ToolBadge, { toolId: c.tool || selectedNode.tool, small: true }),
                  h(
                    "div",
                    { className: "mm-child-copy" },
                    h("div", { className: "mm-child-title" }, c.title),
                    h("div", { className: "mm-child-meta" }, c.meta || c.externalId || c.summary)
                  ),
                  h(StatusPill, { status: c.status, compact: true })
                )
              )
            ),

          inspectorTab === "attributes" &&
            hasAttributes &&
            h(
              "div",
              { className: "mm-insp-group" },
              attrEntries.map(([k, v]) =>
                h(
                  "div",
                  { key: k, className: "mm-insp-row" },
                  h("span", { className: "mm-insp-key" }, k),
                  h("span", { className: "mm-insp-val" }, String(v))
                )
              )
            ),

          inspectorTab === "notes" &&
            h(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 10 } },
              notes.length === 0
                ? h(
                    "div",
                    { style: { fontSize: 12.5, color: "var(--text-metadata)", padding: "8px 0" } },
                    "No notes yet. Notes here are shared with people and agents who have access to this map."
                  )
                : notes.map((n) =>
                    h(
                      "div",
                      { key: n.id, className: "mm-note-card" },
                      h(
                        "div",
                        { style: { display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-metadata)" } },
                        h("span", { style: { fontWeight: 500, color: "var(--text-subtle)" } }, n.author),
                        h("span", null, (n.createdAt || n.at || "").slice(0, 16).replace("T", " "))
                      ),
                      h("div", { style: { fontSize: 12.5, lineHeight: 1.45, color: "var(--text-standard)" } }, n.text)
                    )
                  ),
              canEdit && h("textarea", {
                className: "mm-textarea",
                rows: 3,
                placeholder: `Add optimization note or decision for ${target.title}…`,
                value: draftNote,
                onChange: (e) => setDraftNote(e.target.value),
                onKeyDown: (e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void handleAddNote();
                },
              }),
              canEdit && h(
                "button",
                {
                  type: "button",
                  className: "mm-btn",
                  disabled: savingNote || !draftNote.trim(),
                  "data-active": draftNote.trim().length > 0,
                  onClick: () => void handleAddNote(),
                  style: { alignSelf: "flex-end" },
                },
                savingNote ? "Saving…" : "Save note"
              )
            )
        )
      );
    }

    // -----------------------------------------------------------------------
    // Render Full Money Map Workspace
    // -----------------------------------------------------------------------
    const dotSize = Math.max(12, Math.round(22 * cam.scale));

    return h(
      "div",
      { className: "mm-root" },
      // Top Bar
      h(
        "header",
        { className: "mm-topbar" },
        h(
          "div",
          { className: "mm-brand" },
          h(
            "div",
            { className: "mm-brand-mark" },
            h(SvgIcon, {
              paths: [
                "M3 19a2 2 0 1 0 4 0a2 2 0 0 0-4 0",
                "M19 7a2 2 0 1 0 0-4a2 2 0 0 0 0 4",
                "M11 19h5.5a3.5 3.5 0 0 0 0-7h-8a3.5 3.5 0 0 1 0-7h4.5",
              ],
              size: 16,
            })
          ),
          h(
            "div",
            { style: { minWidth: 0 } },
            h(
              "div",
              { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
              h("span", { className: "mm-title" }, graph?.title || "Money Map"),
              h("span", { className: "mm-mono-chip" }, businessName || businessId),
              frontierSummary.total > 0
                ? h(
                    "span",
                    { className: "mm-illum-pill", title: "Saved map revision" },
                    `Rev ${graph.revision ?? 0}`
                  )
                : null
            ),
            h(
              "div",
              { className: "mm-sub" },
              loading && !graph
                ? "Loading live map from Platform Control…"
                : `${counts.nodes} cards · ${counts.children} details · ${graph?.edges?.length || 0} links${graph?.persisted === false ? " · starter map" : ""}`
            )
          )
        ),

        // Universal Spotlight Switcher (highlights in place without hiding the business)
        h(
          "div",
          { className: "mm-seg", role: "tablist", "aria-label": "Map spotlight" },
          MAP_MODES.map((m) => {
            const badgeCount =
              m.id === "attention" ? debtItems.length : m.id === "planned" ? frontierSummary.frontiers : 0;
            return h(
              "button",
              {
                key: m.id,
                type: "button",
                role: "tab",
                "aria-selected": mode === m.id,
                className: "mm-seg-btn",
                "data-active": mode === m.id,
                onClick: () => {
                  clearScope();
                  setMode(m.id);
                  setUserFocused(false);
                  setSelectedEdgeId(null);
                  if (m.id === "attention") {
                    setSelected(null);
                    setDebtQueueOpen(true);
                  } else if (m.id === "planned") {
                    setSelected(null);
                    setDebtQueueOpen(false);
                  } else {
                    setDebtQueueOpen(false);
                  }
                },
              },
              m.label,
              badgeCount > 0
                ? h(
                    "span",
                    { className: "mm-mode-count", "data-tone": m.id === "attention" ? "risk" : undefined },
                    badgeCount
                  )
                : null
            );
          })
        ),

        // Search, Zoom & Sync Controls
        h(
          "div",
          { className: "mm-controls" },
          h(
            "div",
            { className: "mm-search-wrap" },
            h(
              "span",
              { className: "mm-search-icon" },
              h(SvgIcon, { paths: ["M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0", "M21 21l-6-6"], size: 13 })
            ),
            h("input", {
              className: "mm-search",
              type: "text",
              placeholder: "Find system, flow, ID…",
              value: search,
              onChange: (e) => { setPath(null); setSearch(e.target.value); },
              onKeyDown: (e) => {
                if (e.key === "Enter" && visibleNodes[0]) focusNode(visibleNodes[0].id);
                if (e.key === "Escape") setSearch("");
              },
            }),
            search
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "mm-search-clear",
                    onClick: () => setSearch(""),
                    "aria-label": "Clear search",
                  },
                  h(SvgIcon, { paths: ["M18 6l-12 12", "M6 6l12 12"], size: 12 })
                )
              : null
          ),
          allExpandableIds.length > 0
            ? h(
                "button",
                { type: "button", className: "mm-btn", onClick: toggleExpandAll },
                anyCollapsed ? "Expand all" : "Collapse all"
              )
            : null,
          h(
            "button",
            { type: "button", className: "mm-btn mm-btn-icon", onClick: () => zoomBy(0.86), title: "Zoom out" },
            h(SvgIcon, { paths: "M5 12h14", size: 13 })
          ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              onClick: fitToView,
              title: "Fit entire Money Map to view",
              style: { minWidth: 54, fontVariantNumeric: "tabular-nums" },
            },
            `${Math.round(cam.scale * 100)}%`
          ),
          h(
            "button",
            { type: "button", className: "mm-btn mm-btn-icon", onClick: () => zoomBy(1.16), title: "Zoom in" },
            h(SvgIcon, { paths: ["M12 5v14", "M5 12h14"], size: 13 })
          ),
          canEdit && graph && h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              disabled: syncing,
              onClick: () => void handleSyncConnections(),
              title: "Sync live Black 4 connections & warehouse onto this Money Map",
            },
            syncing ? "Syncing…" : "Sync connections"
          ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              disabled: loading,
              onClick: () => void loadMap(businessId, mapKey, { preserveSelection: true }),
              title: "Reload latest Money Map from Platform Control",
            },
            loading ? "Loading…" : "Refresh"
          )
        )
      ),

      notice
        ? h(
            "div",
            { className: "mm-banner", "data-tone": "info" },
            h("span", null, notice),
            h(
              "button",
              { type: "button", className: "mm-btn", onClick: () => setNotice(null) },
              "Dismiss"
            )
          )
        : null,

      // Dynamic Tool Filter Strip (adapts automatically to this business's actual stack)
      h(
        "div",
        { className: "mm-filterbar" },
        h(
          "div",
          { className: "mm-tool-chips" },
          h(
            "button",
            {
              type: "button",
              className: "mm-tool-chip",
              "data-active": toolFilter === "all",
              onClick: clearScope,
              style: { paddingLeft: 10 },
            },
            "All tools"
          ),
          toolEntries.map(({ toolId, count }) => {
            const t = resolveToolSpec(toolId);
            return h(
              "button",
              {
                key: toolId,
                type: "button",
                className: "mm-tool-chip",
                "data-active": toolFilter === toolId,
                onClick: () => { setPath(null); setToolFilter((curr) => (curr === toolId ? "all" : toolId)); },
              },
              h(ToolBadge, { toolId, small: true }),
              h("span", null, t.name),
              h("span", { style: { color: "var(--text-metadata)", fontSize: 10.5 } }, count)
            );
          })
        ),
        toolEntries.length <= 6
          ? h(
              "span",
              { style: { fontSize: 11, color: "var(--text-metadata)", whiteSpace: "nowrap" } },
              "Click any system or handoff to inspect · Drag to pan · Scroll to zoom"
            )
          : null
      ),

      routes.length > 0 && h("nav", { className: "mm-route", "aria-label": "Business paths" },
        h("select", {
          "aria-label": "Trace a path", value: route?.label || "",
          onChange: e => {
            const next = routes.find(r => r.label === e.target.value);
            clearScope();
            setPath(next?.label || null);
            setDebtQueueOpen(false);
            setSelectedEdgeId(null);
            setMode("all");
            setUserFocused(false);
            setExpanded({});
            setSelected(next ? { nodeId: next.steps[0].id } : null);
            setInspectorTab("overview");
          }
        }, h("option", { value: "" }, "All paths"),
          routes.map(r => h("option", { key: r.label, value: r.label }, r.label))),
        !route && h("span", null, "Choose a path to trace the steps. Each ? marks a gap."),
        route?.steps.map((node,i,steps) => {
          const link = i && graph.edges?.find(e => edgeFrom(e) === steps[i-1].id && edgeTo(e) === node.id);
          return h(React.Fragment, { key: node.id },
            i > 0 && (link ? h("button", { type: "button", className: "mm-handoff",
              title: link.summary || link.label, "aria-label": "Inspect handoff to " + node.title,
              onClick: () => focusEdge(link.id) }, link.kind === "gap" || link.status === "planned" ? "?" : "→")
              : h("span", { title: "No direct link recorded" }, "⋯")),
            h("button", { type: "button", className: "mm-step", "aria-pressed": selected?.nodeId === node.id,
              onClick: () => focusNode(node.id) }, node.attributes["Short label"] || node.title));
        })),

      // Workspace Split: Infinite Canvas + Inspector Drawer
      h(
        "div",
        { className: "mm-workspace" },
        h(
          "div",
          {
            ref: viewportRef,
            className: "mm-canvas-viewport",
            "data-tracing": Boolean(route),
            "data-panning": panning,
            onPointerDown: onPointerDownCanvas,
            onPointerMove: onPointerMoveCanvas,
            onPointerUp: onPointerUpCanvas,
            onPointerCancel: onPointerUpCanvas,
            onWheel: onWheelCanvas,
            onDoubleClick: (e) => {
              if (!e.target.closest(".mm-node, .mm-hud-bottom")) fitToView();
            },
            style: {
              backgroundImage: `radial-gradient(var(--texture-dots-color, rgba(128,128,128,0.22)) 1.15px, transparent 1.15px)`,
              backgroundSize: `${dotSize}px ${dotSize}px`,
              backgroundPosition: `${cam.x % dotSize}px ${cam.y % dotSize}px`,
            },
          },
          h(
            "div",
            {
              className: "mm-world",
              style: {
                width: layout.worldW,
                height: layout.worldH,
                transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.scale})`,
              },
            },
            layout.stageBoxes.map(({ lane, x, y, w, h: sh }) =>
              h(
                "div",
                {
                  key: lane.id,
                  className: "mm-stage-col",
                  style: { left: x, top: y, width: w, height: sh },
                },
                h(
                  "div",
                  { className: "mm-stage-header" },
                  h("span", { className: "mm-stage-title" }, lane.title),
                  lane.subtitle ? h("span", { className: "mm-stage-sub" }, lane.subtitle) : null
                )
              )
            ),

            h(
              "svg",
              {
                width: layout.worldW,
                height: layout.worldH,
                style: { position: "absolute", top: 0, left: 0, pointerEvents: "none", overflow: "visible", zIndex: 2 },
              },
              edgePathElements,
              childWireElements
            ),

            h(
              "svg",
              {
                width: layout.worldW,
                height: layout.worldH,
                style: { position: "absolute", top: 0, left: 0, pointerEvents: "none", overflow: "visible", zIndex: 7 },
              },
              edgePillElements
            ),

            visibleNodes.map((node) => {
              const box = layout.positions.get(node.id);
              if (!box) return null;
              const isSelected = selected?.nodeId === node.id && !selected?.childId;
              const hasChildren = Array.isArray(node.children) && node.children.length > 0;
              const isExpanded = Boolean(expanded[node.id]);
              const isFrontier = isFrontierNode(node);
              const isDimmed =
                Boolean(connectedIds && !connectedIds.has(node.id)) ||
                Boolean(spotlightIds && !spotlightIds.has(node.id));
              const noteCount = notesForTarget(graph?.notes, node.id).length;
              const st = normalizeStatus(node.status);
              const t = resolveToolSpec(node.tool);
              const topMetrics = Array.isArray(node.metrics) ? node.metrics.slice(0, 2) : [];

              return h(
                "div",
                {
                  key: node.id,
                  className: "mm-node",
                  "data-selected": isSelected,
                  "data-dimmed": isDimmed,
                  "data-planned": st === "planned",
                  "data-frontier": isFrontier,
                  "data-risk": st === "risk",
                  "data-attention": st === "attention",
                  style: {
                    left: box.x,
                    top: box.y,
                    width: box.w,
                    zIndex: isSelected ? 9 : 4,
                  },
                  onMouseEnter: () => setHoveredNodeId(node.id),
                  onMouseLeave: () => setHoveredNodeId((curr) => (curr === node.id ? null : curr)),
                  onClick: (e) => {
                    e.stopPropagation();
                    setSelected({ nodeId: node.id, childId: null });
                    setSelectedEdgeId(null);
                    setDebtQueueOpen(false);
                    setUserFocused(true);
                    setInspectorTab("overview");
                    if (hasChildren && (node.kind === "website" || node.kind === "form") && !expanded[node.id]) {
                      toggleExpand(node.id, true);
                    }
                  },
                },
                h(
                  "div",
                  { className: "mm-node-body" },
                  h(
                    "div",
                    { className: "mm-node-head" },
                    h(
                      "div",
                      { className: "mm-node-tool" },
                      route && h("strong", { className: "mm-step-number" }, String(box.step).padStart(2,"0")),
                      h(ToolBadge, { toolId: node.tool }),
                      h("span", { className: "mm-node-tool-label" }, isFrontier ? "WE CAN’T SEE THIS YET" : node.toolLabel || t.name)
                    ),
                    isFrontier
                      ? h("span", { className: "mm-mono-chip", style: { fontSize: 9.5 } }, "NOT LINKED")
                      : h(StatusPill, { status: node.status, compact: true })
                  ),
                  h("div", { className: "mm-node-title" }, node.title),
                  h("div", { className: "mm-node-sub" }, node.subtitle),
                  topMetrics.length > 0
                    ? h(
                        "div",
                        { className: "mm-node-metrics" },
                        topMetrics.map((m) =>
                          h(
                            "span",
                            { key: m.label, className: "mm-metric-chip", title: `${m.label}: ${m.value}` },
                            m.value
                          )
                        )
                      )
                    : null,
                  h(
                    "div",
                    { className: "mm-node-meta" },
                    node.externalId
                      ? h("span", { className: "mm-mono-chip", title: node.externalId }, node.externalId)
                      : node.attributes?.Owner
                      ? h("span", { className: "mm-mono-chip" }, node.attributes.Owner)
                      : node.connectionId
                      ? h("span", { className: "mm-mono-chip", title: node.connectionId }, node.connectionHealth || "Unknown")
                      : h("span"),
                    noteCount > 0 ? h("span", { className: "mm-note-badge" }, `${noteCount} note${noteCount > 1 ? "s" : ""}`) : null
                  )
                ),
                hasChildren &&
                  h(
                    "div",
                    {
                      className: "mm-expand-bar",
                      onClick: (e) => {
                        e.stopPropagation();
                        toggleExpand(node.id);
                        setSelected({ nodeId: node.id, childId: null });
                        setSelectedEdgeId(null);
                        setDebtQueueOpen(false);
                        setUserFocused(true);
                      },
                    },
                    h("span", null, `${node.children.length} ${node.expandableLabel || "items"}`),
                    h(
                      "span",
                      { style: { display: "inline-flex", alignItems: "center", gap: 4 } },
                      isExpanded ? "Collapse" : "Expand",
                      h(SvgIcon, {
                        paths: isExpanded ? "M6 15l6-6l6 6" : "M6 9l6 6l6-6",
                        size: 13,
                      })
                    )
                  ),
                hasChildren &&
                  isExpanded &&
                  h(
                    "div",
                    { className: "mm-children-list" },
                    node.children.map((child) => {
                      const childSel = selected?.nodeId === node.id && selected?.childId === child.id;
                      const cs = STATUS_META[normalizeStatus(child.status)] || STATUS_META.staged;
                      return h(
                        "div",
                        {
                          key: child.id,
                          className: "mm-child-row",
                          "data-selected": childSel,
                          style: { height: CHILD_ROW_H, boxSizing: "border-box" },
                          onClick: (e) => {
                            e.stopPropagation();
                            setSelected({ nodeId: node.id, childId: child.id });
                            setSelectedEdgeId(null);
                            setDebtQueueOpen(false);
                            setUserFocused(true);
                            setInspectorTab("overview");
                          },
                        },
                        h(ToolBadge, { toolId: child.tool || node.tool, small: true }),
                        h(
                          "div",
                          { className: "mm-child-copy" },
                          h("div", { className: "mm-child-title" }, child.title),
                          h("div", { className: "mm-child-meta" }, child.meta || child.externalId || "")
                        ),
                        h("span", {
                          className: "mm-status-dot",
                          title: cs.label,
                          style: { background: cs.dot, width: 7, height: 7 },
                        })
                      );
                    })
                  )
              );
            })
          ),

          // Bottom-left Interactive Minimap + Legend
          !route && h(
            "div",
            { className: "mm-hud-bottom" },
            h(
              "div",
              {
                className: "mm-minimap",
                title: "Click anywhere to jump camera",
                onClick: (e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const rx = (e.clientX - rect.left) / rect.width;
                  const ry = (e.clientY - rect.top) / rect.height;
                  const vp = viewportRef.current?.getBoundingClientRect();
                  if (!vp) return;
                  setCam((prev) => ({
                    ...prev,
                    x: vp.width / 2 - rx * layout.worldW * prev.scale,
                    y: vp.height / 2 - ry * layout.worldH * prev.scale,
                  }));
                },
              },
              h(
                "svg",
                {
                  width: "100%",
                  height: "100%",
                  viewBox: `0 0 ${layout.worldW} ${layout.worldH}`,
                  preserveAspectRatio: "xMidYMid meet",
                },
                visibleNodes.map((n) => {
                  const b = layout.positions.get(n.id);
                  if (!b) return null;
                  const m = STATUS_META[normalizeStatus(n.status)] || STATUS_META.live;
                  return h("rect", {
                    key: n.id,
                    x: b.x,
                    y: b.y,
                    width: b.w,
                    height: b.h,
                    rx: 18,
                    fill: selected?.nodeId === n.id ? "var(--accent-9, #5f55fa)" : m.dot,
                    fillOpacity: selected?.nodeId === n.id ? 0.9 : 0.45,
                  });
                })
              )
            ),
            h(
              "div",
              { className: "mm-hud-card" },
              ["live", "staged", "attention", "risk", "planned"].map((st) => {
                const m = STATUS_META[st];
                return h(
                  "span",
                  { key: st, style: { display: "inline-flex", alignItems: "center", gap: 5 } },
                  h("span", { className: "mm-status-dot", style: { background: m.dot } }),
                  h("span", null, m.label.split(" · ")[0])
                );
              })
            )
          )
        ),

        renderInspector()
      )
    );
  }

  ctx.pages.register({
    id: "map",
    title: "Money Map",
    primary: true,
    layout: "workspace",
    component: MoneyMapPage,
  });
}
