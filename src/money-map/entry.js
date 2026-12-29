// Business Map (ai.black4.money-map) — Entry Point & Workspace Canvas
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
  // Reusable Interactive Map Canvas Surface (used for Single & Compare panes)
  // -------------------------------------------------------------------------
  function MapCanvasSurface({
    graph,
    loading,
    route,
    mode,
    toolFilter,
    search,
    selected,
    selectedEdgeId,
    userFocused,
    expanded,
    relatedIds,
    compactHud = false,
    fitTrigger,
    controllerRef,
    onScalePercentChange,
    onSelectNode,
    onSelectEdge,
    onToggleExpand,
    onClearFocus,
    onClearScope,
  }) {
    const [hoveredNodeId, setHoveredNodeId] = useState(null);
    const viewportRef = useRef(null);
    const [cam, setCam] = useState({ x: 24, y: 20, scale: 0.78 });
    const [panning, setPanning] = useState(false);
    const panOriginRef = useRef(null);
    const [traceWidth, setTraceWidth] = useState(0);
    React.useLayoutEffect(() => {
      const viewport = viewportRef.current;
      if (!route || !viewport) return;
      const measure = () => setTraceWidth(viewport.clientWidth);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(viewport);
      return () => observer.disconnect();
    }, [route]);
    const columns = traceWidth >= 900 ? 3 : traceWidth >= 590 ? 2 : 1;
    const fitKeyRef = useRef(null);
    const lastPctRef = useRef(78);

    useEffect(() => {
      const pct = Math.round(cam.scale * 100);
      if (pct !== lastPctRef.current) {
        lastPctRef.current = pct;
        onScalePercentChange?.(pct);
      }
    }, [cam.scale, onScalePercentChange]);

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

    const layout = useMemo(
      () =>
        route
          ? traceLayout(visibleNodes, expanded, columns)
          : computeLayout(
              graph?.lanes?.filter((l) => visibleNodes.some((n) => n.laneId === l.id)),
              visibleNodes,
              expanded
            ),
      [graph?.lanes, visibleNodes, expanded, route, columns]
    );

    const fitToView = useCallback((reading = false) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) return;
      const pad = compactHud ? 24 : 36;
      const sx = (rect.width - pad * 2) / Math.max(layout.worldW, 600);
      const sy = (rect.height - pad * 2) / Math.max(layout.worldH, 400);
      const minScale = compactHud ? 0.2 : 0.42;
      // Start a path at a readable size. The zoom percentage still fits the whole path.
      const scale = route && reading
        ? Math.min(1, (rect.width - 16) / layout.worldW)
        : Math.max(route ? 0.1 : minScale, Math.min(0.95, Math.min(sx, sy)));
      const x = Math.max(12, (rect.width - layout.worldW * scale) / 2);
      const y = Math.max(12, (rect.height - layout.worldH * scale) / 2);
      setCam({ x, y, scale });
    }, [layout.worldW, layout.worldH, compactHud, route]);

    useEffect(() => {
      const key = route ? [fitTrigger, traceWidth].join("/") : fitTrigger;
      if (fitTrigger && fitKeyRef.current !== key && viewportRef.current) {
        const id = requestAnimationFrame(() => {
          fitKeyRef.current = key;
          fitToView(true);
        });
        return () => cancelAnimationFrame(id);
      }
    }, [fitTrigger, fitToView, route, traceWidth]);

    const ensureNodeVisible = useCallback(
      (nodeId) => {
        const box = layout.positions.get(nodeId);
        const el = viewportRef.current;
        if (!box || !el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width < 100 || rect.height < 100) return;
        setCam((prev) => {
          const left = prev.x + box.x * prev.scale;
          const right = prev.x + (box.x + box.w) * prev.scale;
          const top = prev.y + box.y * prev.scale;
          const bottom = prev.y + (box.y + Math.min(box.h, 240)) * prev.scale;
          const pad = 20;
          let nx = prev.x;
          let ny = prev.y;
          if (right > rect.width - pad) nx -= right - (rect.width - pad);
          if (left + (nx - prev.x) < pad) nx += pad - (left + (nx - prev.x));
          if (bottom > rect.height - pad) ny -= bottom - (rect.height - pad);
          if (top + (ny - prev.y) < pad) ny += pad - (top + (ny - prev.y));
          if (nx === prev.x && ny === prev.y) return prev;
          return { ...prev, x: nx, y: ny };
        });
      },
      [layout.positions]
    );

    const focusNode = useCallback(
      (nodeId, childId = null) => {
        const box = layout.positions.get(nodeId);
        if (!box) onClearScope?.();
        onSelectNode(nodeId, childId);
        const el = viewportRef.current;
        if (box && el) {
          const rect = el.getBoundingClientRect();
          const targetScale = Math.max(cam.scale, compactHud ? 0.72 : 0.86);
          const cx = box.x + box.w / 2;
          const cy = box.y + Math.min(box.h, 240) / 2;
          setCam({
            scale: targetScale,
            x: rect.width / 2 - cx * targetScale,
            y: rect.height / 2 - cy * targetScale,
          });
        }
      },
      [layout.positions, cam.scale, compactHud, onClearScope, onSelectNode]
    );

    const focusEdge = useCallback(
      (edgeId) => {
        const edge = (graph?.edges || []).find((e) => e.id === edgeId);
        onSelectEdge(edgeId);
        if (!edge) return;
        const fromBox = layout.positions.get(edgeFrom(edge));
        const toBox = layout.positions.get(edgeTo(edge));
        const el = viewportRef.current;
        if (fromBox && toBox && el) {
          const rect = el.getBoundingClientRect();
          const targetScale = Math.max(cam.scale, compactHud ? 0.68 : 0.82);
          const cx = (fromBox.x + fromBox.w / 2 + toBox.x + toBox.w / 2) / 2;
          const cy = (fromBox.y + toBox.y) / 2 + 64;
          setCam({
            scale: targetScale,
            x: rect.width / 2 - cx * targetScale,
            y: rect.height / 2 - cy * targetScale,
          });
        }
      },
      [graph?.edges, layout.positions, cam.scale, compactHud, onSelectEdge]
    );

    const zoomBy = useCallback(
      (factor) => {
        const el = viewportRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const mx = rect.width / 2;
        const my = rect.height / 2;
        setCam((prev) => {
          const nextScale = Math.max(0.25, Math.min(1.8, prev.scale * factor));
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            x: mx - (mx - prev.x) * ratio,
            y: my - (my - prev.y) * ratio,
          };
        });
      },
      []
    );

    if (controllerRef) {
      controllerRef.current = { fitToView, zoomBy, focusNode, focusEdge, visibleNodes };
    }

    const activeFocusId = hoveredNodeId || (userFocused ? selected?.nodeId : null) || null;
    const connectedIds = useMemo(
      () => collectLineage(activeFocusId, visibleNodes, visibleEdges, userFocused ? selected : null, expanded),
      [activeFocusId, visibleNodes, visibleEdges, userFocused, selected, expanded]
    );

    const onPointerDownCanvas = (e) => {
      if (e.button !== 0) return;
      if (e.target.closest(".mm-node, .mm-edge-pill, .mm-hud-bottom")) return;
      setPanning(true);
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const onPointerMoveCanvas = (e) => {
      const origin = panOriginRef.current;
      if (!panning || !origin) return;
      const dx = e.clientX - origin.sx;
      const dy = e.clientY - origin.sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) origin.moved = true;
      // React can run this updater after pointer-up clears the ref, so never read the ref inside it.
      const x = origin.cx + dx;
      const y = origin.cy + dy;
      setCam((prev) => ({ ...prev, x, y }));
    };

    const onPointerUpCanvas = () => {
      const wasClick = panning && panOriginRef.current && !panOriginRef.current.moved;
      setPanning(false);
      panOriginRef.current = null;
      if (wasClick) onClearFocus?.();
    };

    const onWheelCanvas = (e) => {
      e.preventDefault();
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (route && !e.ctrlKey && !e.metaKey) {
        setCam((prev) => {
          const spare = rect.height - layout.worldH * prev.scale;
          const y = spare >= 24 ? spare / 2 : Math.max(spare - 12, Math.min(12, prev.y - e.deltaY));
          return { ...prev, x: prev.x - e.deltaX, y };
        });
      } else if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.09 : 0.92;
        setCam((prev) => {
          const nextScale = Math.max(0.25, Math.min(1.8, prev.scale * factor));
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

      if (route && toBox.step !== fromBox.step + 1) continue;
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
              onSelectEdge(edge.id);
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
            strokeDasharray:
              isFrontierEdge || st === "staged" || st === "planned" || st === "attention" ? "6 4" : undefined,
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
        const pillText = route
          ? isFrontierEdge
            ? "?"
            : geo.arrow
          : edge.label.length > 26
          ? `${edge.label.slice(0, 25)}…`
          : edge.label;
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
                onSelectEdge(edge.id);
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

    const dotSize = Math.max(12, Math.round(22 * cam.scale));

    return h(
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
      loading && !graph
        ? h("div", { className: "mm-pane-loading" }, "Loading map view…")
        : null,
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
          const isRelated = Boolean(!isSelected && relatedIds?.has(node.id));
          const hasChildren = Array.isArray(node.children) && node.children.length > 0;
          const isExpanded = Boolean(expanded[node.id]);
          const isFrontier = isFrontierNode(node);
          const isDimmed =
            !isRelated &&
            (Boolean(connectedIds && !connectedIds.has(node.id)) ||
              Boolean(spotlightIds && !spotlightIds.has(node.id)));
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
              "data-related": isRelated,
              "data-dimmed": isDimmed,
              "data-planned": st === "planned",
              "data-frontier": isFrontier,
              "data-risk": st === "risk",
              "data-attention": st === "attention",
              style: {
                left: box.x,
                top: box.y,
                width: box.w,
                zIndex: isSelected ? 9 : isRelated ? 7 : 4,
              },
              onMouseEnter: () => setHoveredNodeId(node.id),
              onMouseLeave: () => setHoveredNodeId((curr) => (curr === node.id ? null : curr)),
              onClick: (e) => {
                e.stopPropagation();
                onSelectNode(node.id, null);
                if (compactHud) requestAnimationFrame(() => ensureNodeVisible(node.id));
                if (hasChildren && (node.kind === "website" || node.kind === "form") && !expanded[node.id]) {
                  onToggleExpand(node.id, true);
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
                  route && h("strong", { className: "mm-step-number" }, String(box.step).padStart(2, "0")),
                  h(ToolBadge, { toolId: node.tool }),
                  h(
                    "span",
                    { className: "mm-node-tool-label" },
                    isFrontier ? "WE CAN’T SEE THIS YET" : node.toolLabel || t.name
                  )
                ),
                isRelated
                  ? h("span", { className: "mm-related-pill" }, "Related")
                  : isFrontier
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
                    onToggleExpand(node.id);
                    onSelectNode(node.id, null);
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
                        onSelectNode(node.id, child.id);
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
      !route &&
        h(
          "div",
          { className: "mm-hud-bottom" },
          h(
            "div",
            {
              className: "mm-minimap",
              style: compactHud ? { width: 120, height: 72 } : undefined,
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
                const active = selected?.nodeId === n.id || relatedIds?.has(n.id);
                return h("rect", {
                  key: n.id,
                  x: b.x,
                  y: b.y,
                  width: b.w,
                  height: b.h,
                  rx: 18,
                  fill: active ? "var(--accent-9, #5f55fa)" : m.dot,
                  fillOpacity: active ? 0.9 : 0.45,
                });
              })
            )
          ),
          !compactHud &&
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
    );
  }

  // -------------------------------------------------------------------------
  // Main Business Map Workspace Component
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
              "Install or update Black 4 Core, then reload Business Map. Core provides your sign-in and business connections."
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
                : "Sign in through Black 4 Core to open Business Map."
            ),
            bridge.SignInPrompt ? h(bridge.SignInPrompt) : null
          )
        )
      );
    }

    if (!bridge.activeBusinessId || !bridge.moneyMapAccess) {
      return message("Map access required", "In Black 4 Core, select a business where you have map access. If you just received access, reconnect Core.");
    }
    // Remount even on a same-business account change or an A → B → A switch.
    return h(GrantedVisit, { key: bridge.visit, bridge });
  }

  function message(title, text, retry) {
    return h(
      "div",
      { className: "mm-root" },
      h(
        "div",
        { className: "mm-state-shell" },
        h(
          "div",
          { className: "mm-state-card" },
          h("div", { className: "mm-title" }, title),
          h("p", null, text),
          retry && h("button", { type: "button", className: "mm-btn", onClick: retry }, "Retry")
        )
      )
    );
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
    if (!access) {
      return message("Map unavailable", "Check access in Black 4 Core and try again.", () => {
        blocked.current = false;
        setAccess("checking");
        retry((value) => value + 1);
      });
    }
    return h(MapCanvas, { key: access, bridge, canEdit: access === "edit", deny });
  }

  function MapCanvas({ bridge, canEdit, deny }) {
    const businessId = bridge.activeBusinessId;
    const businessName = bridge.activeBusinessName;

    // Multi-map & Side-by-Side Compare state
    const [mapKey, setMapKey] = useState("primary");
    const [compareMode, setCompareMode] = useState(false);
    const [compareMapKey, setCompareMapKey] = useState(null);
    const [activeSide, setActiveSide] = useState("left");
    const [knownMaps, setKnownMaps] = useState([]);

    const [leftData, setGraph] = useState(null);
    const [rightData, setCompareGraph] = useState(null);
    // A changed selector must never display or mutate the previous map while loading.
    const graph = leftData?.mapKey === mapKey ? leftData : null;
    const compareGraph = compareMode && rightData?.mapKey === compareMapKey ? rightData : null;
    const [loading, setLoading] = useState(false);
    const [compareLoading, setCompareLoading] = useState(false);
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
    const [inspectorTab, setInspectorTab] = useState("overview");
    const [draftNote, setDraftNote] = useState("");
    const [copiedId, setCopiedId] = useState(null);
    const [expanded, setExpanded] = useState({});
    const [compareExpanded, setCompareExpanded] = useState({});
    const [leftScalePct, setLeftScalePct] = useState(78);
    const [rightScalePct, setRightScalePct] = useState(78);

    const leftControllerRef = useRef(null);
    const rightControllerRef = useRef(null);
    const loadSeqRef = useRef(0);
    const compareLoadSeqRef = useRef(0);

    const mergeKnownMaps = useCallback((incomingGraph) => {
      const next = listAvailableMaps(incomingGraph);
      if (!next.length) return;
      setKnownMaps((prev) => {
        const byKey = new Map(prev.map((m) => [m.mapKey, m]));
        for (const item of next) byKey.set(item.mapKey, item);
        const merged = [...byKey.values()];
        merged.sort((a, b) => {
          if (a.mapKey === "primary" && b.mapKey !== "primary") return -1;
          if (b.mapKey === "primary" && a.mapKey !== "primary") return 1;
          return 0;
        });
        return merged;
      });
    }, []);

    const loadMap = useCallback(
      async (targetBusinessId = businessId, targetMapKey = mapKey, { preserveSelection = false } = {}) => {
        if (appClient.getSnapshot() !== bridge || !targetBusinessId || !targetMapKey) return;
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
          if (data?.businessId !== businessId || data?.mapKey !== targetMapKey || !Array.isArray(data.nodes)) {
            deny();
            return;
          }
          setGraph({ ...data, title: mapDisplayTitle(data.title) });
          mergeKnownMaps(data);
          if (!preserveSelection) {
            const initExp = {};
            for (const n of data.nodes || []) {
              if (n.defaultExpanded) initExp[n.id] = true;
            }
            setExpanded(initExp);
            const start = mapRoutes(data)[0];
            setPath(start?.label || null);
            const first = start?.steps[0] || data.nodes[0];
            setActiveSide("left");
            setSelected(first ? { nodeId: first.id, childId: null } : null);
            setSelectedEdgeId(null);
            setDebtQueueOpen(false);
            setUserFocused(false);
            setToolFilter("all");
            setMode("all");
            setSearch("");
            setInspectorTab("overview");
          }
        } catch {
          deny();
        } finally {
          if (seq === loadSeqRef.current) setLoading(false);
        }
      },
      [bridge, businessId, mapKey, deny, mergeKnownMaps]
    );

    const loadCompareMap = useCallback(
      async (targetBusinessId = businessId, targetMapKey = compareMapKey, { preserveExpanded = false } = {}) => {
        if (appClient.getSnapshot() !== bridge || !targetBusinessId || !targetMapKey) return;
        const seq = ++compareLoadSeqRef.current;
        setCompareLoading(true);
        try {
          const response = await appClient.call("get_money_map", {
            businessId: targetBusinessId,
            mapKey: targetMapKey,
          });
          const data = response?.data ?? response;
          if (seq !== compareLoadSeqRef.current) return;
          if (appClient.getSnapshot() !== bridge) return;
          if (data?.businessId !== businessId || data?.mapKey !== targetMapKey || !Array.isArray(data.nodes)) {
            deny();
            return;
          }
          setCompareGraph({ ...data, title: mapDisplayTitle(data.title) });
          mergeKnownMaps(data);
          if (!preserveExpanded) {
            const initExp = {};
            for (const n of data.nodes || []) {
              if (n.defaultExpanded) initExp[n.id] = true;
            }
            setCompareExpanded(initExp);
          }
        } catch {
          deny();
        } finally {
          if (seq === compareLoadSeqRef.current) setCompareLoading(false);
        }
      },
      [bridge, businessId, compareMapKey, deny, mergeKnownMaps]
    );

    useEffect(() => {
      void loadMap(businessId, mapKey);
      return () => {
        ++loadSeqRef.current;
      };
    }, [businessId, mapKey, loadMap]);

    useEffect(() => {
      if (!compareMode || !compareMapKey) {
        ++compareLoadSeqRef.current;
        setCompareGraph(null);
        setCompareLoading(false);
        return;
      }
      void loadCompareMap(businessId, compareMapKey);
      return () => {
        ++compareLoadSeqRef.current;
      };
    }, [compareMode, businessId, compareMapKey, loadCompareMap]);

    const availableMaps = useMemo(() => {
      const byKey = new Map(knownMaps.map((m) => [m.mapKey, m]));
      for (const m of listAvailableMaps(graph)) byKey.set(m.mapKey, m);
      for (const m of listAvailableMaps(compareGraph)) byKey.set(m.mapKey, m);
      const list = [...byKey.values()];
      list.sort((a, b) => {
        if (a.mapKey === "primary" && b.mapKey !== "primary") return -1;
        if (b.mapKey === "primary" && a.mapKey !== "primary") return 1;
        return 0;
      });
      return list;
    }, [knownMaps, graph, compareGraph]);

    // Ensure compare mode closes gracefully if fewer than 2 maps remain
    useEffect(() => {
      if (compareMode && availableMaps.length < 2) {
        setCompareMode(false);
        setActiveSide("left");
      }
    }, [compareMode, availableMaps.length]);

    const activeGraph = compareMode && activeSide === "right" ? compareGraph : graph;
    const otherGraph = compareMode ? (activeSide === "right" ? graph : compareGraph) : null;

    useEffect(() => setDraftNote(""), [activeSide, activeGraph?.mapKey, selected?.nodeId, selected?.childId]);

    const routes = useMemo(() => (compareMode ? [] : mapRoutes(graph)), [graph, compareMode]);
    const route = compareMode ? null : routes.find((r) => r.label === path);

    const clearScope = useCallback(() => {
      setPath(null);
      setSearch("");
      setToolFilter("all");
    }, []);

    const handleSelectLeftMap = (nextKey) => {
      if (!nextKey || nextKey === mapKey) return;
      if (compareMode && nextKey === compareMapKey) {
        setCompareMapKey(mapKey);
      }
      setMapKey(nextKey);
      setActiveSide("left");
      setSelected(null);
      setSelectedEdgeId(null);
      setDebtQueueOpen(false);
      setUserFocused(false);
    };

    const handleSelectRightMap = (nextKey) => {
      if (!nextKey || nextKey === compareMapKey) return;
      if (nextKey === mapKey) {
        setMapKey(compareMapKey || "primary");
      }
      setCompareMapKey(nextKey);
      setActiveSide("right");
      setSelected(null);
      setSelectedEdgeId(null);
      setDebtQueueOpen(false);
      setUserFocused(false);
    };

    const handleToggleCompare = () => {
      if (availableMaps.length < 2) return;
      if (compareMode) {
        setCompareMode(false);
        setActiveSide("left");
        setSelected(null);
        setSelectedEdgeId(null);
        setUserFocused(false);
      } else {
        const rightKey = pickCompareMapKey(availableMaps, mapKey, compareMapKey);
        if (!rightKey) return;
        setCompareMapKey(rightKey);
        setCompareMode(true);
        setPath(null);
        setActiveSide("left");
        setDebtQueueOpen(false);
        setSelected(null);
        setSelectedEdgeId(null);
        setUserFocused(false);
      }
    };

    const handleSwapCompare = () => {
      if (!compareMode || !compareMapKey) return;
      const prevLeft = mapKey;
      const prevRight = compareMapKey;
      setMapKey(prevRight);
      setCompareMapKey(prevLeft);
      setActiveSide((curr) => (curr === "left" ? "right" : "left"));
      setSelected(null);
      setSelectedEdgeId(null);
      setUserFocused(false);
    };

    const handleOpenFullView = (targetKey) => {
      setCompareMode(false);
      setActiveSide("left");
      setSelected(null);
      setSelectedEdgeId(null);
      setUserFocused(false);
      if (targetKey && targetKey !== mapKey) setMapKey(targetKey);
    };

    const toggleExpandFor = useCallback((side, nodeId, force) => {
      const setter = side === "right" ? setCompareExpanded : setExpanded;
      setter((prev) => ({ ...prev, [nodeId]: force !== undefined ? force : !prev[nodeId] }));
    }, []);

    const leftExpandableIds = useMemo(
      () => (graph?.nodes || []).filter((n) => (n.children || []).length > 0).map((n) => n.id),
      [graph?.nodes]
    );
    const leftAnyCollapsed = leftExpandableIds.some((id) => !expanded[id]);
    const toggleExpandAllLeft = () => {
      const next = {};
      for (const id of leftExpandableIds) next[id] = leftAnyCollapsed;
      setExpanded(next);
    };

    const rightExpandableIds = useMemo(
      () => (compareGraph?.nodes || []).filter((n) => (n.children || []).length > 0).map((n) => n.id),
      [compareGraph?.nodes]
    );
    const rightAnyCollapsed = rightExpandableIds.some((id) => !compareExpanded[id]);
    const toggleExpandAllRight = () => {
      const next = {};
      for (const id of rightExpandableIds) next[id] = rightAnyCollapsed;
      setCompareExpanded(next);
    };

    const handleSyncConnections = async (targetSide = "left") => {
      const targetGraph = targetSide === "right" ? compareGraph : graph;
      const targetKey = targetGraph?.mapKey || (targetSide === "right" ? compareMapKey : mapKey);
      if (!canEdit || !targetGraph || appClient.getSnapshot() !== bridge || !businessId || syncing) return;
      const sequence = targetSide === "right" ? compareLoadSeqRef : loadSeqRef;
      const started = sequence.current;
      setSyncing(true);
      setNotice(null);
      try {
        const res = await appClient.call("update_money_map", {
          businessId,
          mapKey: targetKey,
          action: "sync_connections",
          expectedRevision: targetGraph.revision,
        });
        if (sequence.current !== started) return;
        setNotice(res?.summary || "Synced live Black 4 connections.");
        if (targetSide === "right") {
          await loadCompareMap(businessId, targetKey, { preserveExpanded: true });
        } else {
          await loadMap(businessId, targetKey, { preserveSelection: true });
        }
      } catch {
        deny();
      } finally {
        setSyncing(false);
      }
    };

    const handleAddNote = async () => {
      const text = draftNote.trim();
      const targetId = selected?.nodeId;
      if (!canEdit || appClient.getSnapshot() !== bridge || !text || !targetId || !businessId || !activeGraph || savingNote) {
        return;
      }
      const targetSide = compareMode ? activeSide : "left";
      const targetKey = activeGraph.mapKey;
      const sequence = targetSide === "right" ? compareLoadSeqRef : loadSeqRef;
      const started = sequence.current;
      setSavingNote(true);
      try {
        await appClient.call("update_money_map", {
          businessId,
          mapKey: targetKey,
          action: "add_note",
          nodeId: targetId,
          expectedRevision: activeGraph.revision,
          noteText: selectedChild ? `[${selectedChild.id}] ${text}` : text,
        });
        if (sequence.current !== started) return;
        setDraftNote((draft) => draft.trim() === text ? "" : draft);
        if (targetSide === "right") {
          await loadCompareMap(businessId, targetKey, { preserveExpanded: true });
        } else {
          await loadMap(businessId, targetKey, { preserveSelection: true });
        }
      } catch {
        deny();
      } finally {
        setSavingNote(false);
      }
    };

    const copyAgentRef = (targetGraph, node, child) => {
      if (!targetGraph) return;
      const target = child || node;
      const spec = resolveToolSpec(target.tool);
      const refText = formatAgentRef(targetGraph, node, child, spec.name);
      try {
        navigator.clipboard?.writeText(refText);
      } catch {
        // clipboard unavailable
      }
      setCopiedId(target.id);
      setTimeout(() => setCopiedId((curr) => (curr === target.id ? null : curr)), 1500);
    };

    const counts = useMemo(() => summarizeGraph(graph), [graph]);
    const compareCounts = useMemo(() => summarizeGraph(compareGraph), [compareGraph]);
    const debtItems = useMemo(() => mapDecisions(activeGraph), [activeGraph]);
    const frontierSummary = useMemo(() => summarizeFrontiers(activeGraph), [activeGraph]);

    const toolEntries = useMemo(() => {
      const combined = compareMode
        ? [...(graph?.nodes || []), ...(compareGraph?.nodes || [])]
        : graph?.nodes || [];
      return buildToolCounts(combined);
    }, [compareMode, graph?.nodes, compareGraph?.nodes]);

    const selectedNode = useMemo(
      () => (activeGraph?.nodes || []).find((n) => n.id === selected?.nodeId) || null,
      [activeGraph?.nodes, selected]
    );
    const selectedChild = useMemo(() => {
      if (!selectedNode || !selected?.childId) return null;
      return (selectedNode.children || []).find((c) => c.id === selected.childId) || null;
    }, [selectedNode, selected]);

    const relatedOnOther = useMemo(() => {
      if (!compareMode || !selectedNode || !otherGraph) return new Set();
      return findRelatedNodeIds(selectedNode, otherGraph);
    }, [compareMode, selectedNode, otherGraph]);

    const relatedNodesList = useMemo(() => {
      if (!compareMode || !otherGraph || relatedOnOther.size === 0) return [];
      return (otherGraph.nodes || []).filter((n) => relatedOnOther.has(n.id));
    }, [compareMode, otherGraph, relatedOnOther]);

    const focusNodeOnSide = useCallback((side, nodeId, childId = null) => {
      setActiveSide(side);
      const ctrl = side === "right" ? rightControllerRef.current : leftControllerRef.current;
      if (ctrl) {
        ctrl.focusNode(nodeId, childId);
      } else {
        setSelected({ nodeId, childId });
        setSelectedEdgeId(null);
        setDebtQueueOpen(false);
        setUserFocused(true);
        setInspectorTab("overview");
      }
    }, []);

    const focusEdgeOnSide = useCallback((side, edgeId) => {
      setActiveSide(side);
      const ctrl = side === "right" ? rightControllerRef.current : leftControllerRef.current;
      if (ctrl) {
        ctrl.focusEdge(edgeId);
      } else {
        setSelectedEdgeId(edgeId);
        setSelected(null);
        setDebtQueueOpen(false);
      }
    }, []);

    const handleSelectNodeOn = useCallback(
      (side) => (nodeId, childId = null) => {
        setActiveSide(side);
        setSelected({ nodeId, childId });
        setSelectedEdgeId(null);
        setDebtQueueOpen(false);
        setUserFocused(true);
        setInspectorTab("overview");
      },
      []
    );

    const handleSelectEdgeOn = useCallback(
      (side) => (edgeId) => {
        setActiveSide(side);
        setSelectedEdgeId(edgeId);
        setSelected(null);
        setDebtQueueOpen(false);
      },
      []
    );

    const handleClearFocus = useCallback(() => {
      setUserFocused(false);
      setSelectedEdgeId(null);
    }, []);

    // -----------------------------------------------------------------------
    // Generic Data-Driven Inspector Drawer (Debt Queue, Edge, Frontier, Node)
    // -----------------------------------------------------------------------
    function openCore(tab, item) {
      if (appClient.getSnapshot() !== bridge) return deny();
      if (!appClient.openWorkspace({ businessId, tab, item })) {
        setNotice("This Core version or account cannot open that section. Check the selected business and access in Core.");
      }
    }

    function evidence(targetGraph, node) {
      const attrs = node?.attributes || {};
      const fields = ["Owner", "Expected", "Evidence basis", "Checked", "Missing", "Next check", "Job", "Baseline", "Outcome"];
      const source = targetGraph?.availableConnections?.find((c) => c.connectionId === node?.connectionId);
      return h(
        "div",
        { className: "mm-evidence" },
        fields
          .filter((k) => attrs[k])
          .map((k) => h("div", { key: k }, h("strong", null, k), h("span", null, String(attrs[k])))),
        source &&
          h(
            "div",
            null,
            h("strong", null, "Connection"),
            h(
              "span",
              null,
              [source.displayName, source.health, canEdit && source.accessLevel?.replaceAll("_", " ")].filter(Boolean).join(" · ")
            )
          ),
        canEdit && h(
          "div",
          { className: "mm-jumps" },
          h("button", { type: "button", className: "mm-btn", onClick: () => openCore("tools", node.connectionId) }, "Tools"),
          h("button", { type: "button", className: "mm-btn", onClick: () => openCore("data") }, "Data health"),
          attrs["Job ID"] &&
            h("button", { type: "button", className: "mm-btn", onClick: () => openCore("jobs", attrs["Job ID"]) }, "Jobs")
        )
      );
    }

    function renderInspector() {
      const inspGraph = activeGraph;
      if (!inspGraph) return null;
      const inspSide = compareMode ? activeSide : "left";
      const oppositeSide = inspSide === "right" ? "left" : "right";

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
                h(
                  "div",
                  { style: { fontSize: 11, color: "var(--text-danger, #dc2626)", fontWeight: 600 } },
                  compareMode ? `DECISIONS · ${inspGraph.title}` : "DECISIONS"
                ),
                h(
                  "div",
                  { style: { fontSize: 15, fontWeight: 500, color: "var(--text-standard)", marginTop: 2 } },
                  `${debtItems.length} questions to investigate`
                )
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
                  debtItems.map((item) =>
                    h(
                      "section",
                      { key: item.id, className: "mm-decision" },
                      h("strong", null, item.title),
                      h(
                        "small",
                        null,
                        `${item.count} flag${item.count === 1 ? "" : "s"} · ${item.members.size} linked card${item.members.size === 1 ? "" : "s"}`
                      ),
                      [...item.members.values()].map((node) =>
                        h(
                          "button",
                          {
                            key: node.id,
                            type: "button",
                            className: "mm-debt-card",
                            "data-status": item.status,
                            onClick: () => focusNodeOnSide(inspSide, node.id),
                          },
                          node.title,
                          h("small", null, node.subtitle)
                        )
                      )
                    )
                  )
                )
          )
        );
      }

      if (selectedEdgeId) {
        const edge = (inspGraph.edges || []).find((e) => e.id === selectedEdgeId);
        if (!edge) return null;
        const fromNode = (inspGraph.nodes || []).find((n) => n.id === edgeFrom(edge));
        const toNode = (inspGraph.nodes || []).find((n) => n.id === edgeTo(edge));
        const isGapEdge = edge.kind === "gap" || normalizeStatus(edge.status) === "planned" || isFrontierNode(toNode);
        return h(
          "aside",
          { className: "mm-inspector", key: "edge-" + edge.id, "aria-label": "Handoff inspector" },
          h(
            "div",
            { className: "mm-insp-head" },
            h(
              "div",
              { className: "mm-insp-top" },
              h(
                "div",
                { style: { minWidth: 0 } },
                h(
                  "div",
                  { style: { fontSize: 11, color: "var(--text-metadata)" } },
                  `${compareMode ? `${inspSide === "right" ? "RIGHT" : "LEFT"} · ` : ""}${isGapEdge ? "UNCONNECTED HANDOFF" : `FLOW · ${(edge.kind || "LINK").toUpperCase()}`}`
                ),
                h(
                  "div",
                  { style: { fontSize: 15, fontWeight: 500, color: "var(--text-standard)", lineHeight: 1.25, marginTop: 2 } },
                  edge.label || `${fromNode?.title || "?"} → ${toNode?.title || "?"}`
                )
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
              toNode && h("div", null, h("div", { className: "mm-insp-section-title" }, "Receiving step"), evidence(inspGraph, toNode)),
              h("div", { className: "mm-insp-section-title" }, "Endpoints"),
              h(
                "div",
                { style: { display: "flex", flexDirection: "column", gap: 6 } },
                fromNode &&
                  h(
                    "button",
                    { type: "button", className: "mm-link-chip", onClick: () => focusNodeOnSide(inspSide, fromNode.id) },
                    h(ToolBadge, { toolId: fromNode.tool, small: true }),
                    h("span", null, `From: ${fromNode.title}`)
                  ),
                toNode &&
                  h(
                    "button",
                    { type: "button", className: "mm-link-chip", onClick: () => focusNodeOnSide(inspSide, toNode.id) },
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
        ? [
            ...notesForTarget(inspGraph.notes, targetId),
            ...notesForTarget(inspGraph.notes, selectedNode.id).filter((n) => n.text?.startsWith(`[${targetId}] `)),
          ]
        : notesForTarget(inspGraph.notes, targetId);
      const upstream = (inspGraph.edges || [])
        .filter((e) => edgeTo(e) === selectedNode.id)
        .map((e) => ({ edge: e, node: (inspGraph.nodes || []).find((n) => n.id === edgeFrom(e)) }))
        .filter((x) => x.node);
      const downstream = (inspGraph.edges || [])
        .filter((e) => edgeFrom(e) === selectedNode.id)
        .map((e) => ({ edge: e, node: (inspGraph.nodes || []).find((n) => n.id === edgeTo(e)) }))
        .filter((x) => x.node);

      const hasChildren = Boolean(selectedNode.children?.length && !selectedChild);
      const attrEntries = Object.entries(target.attributes || {}).filter(([, v]) => v !== undefined && v !== null && v !== "");
      const hasAttributes = attrEntries.length > 0;
      const targetTool = resolveToolSpec(target.tool || selectedNode.tool);
      const isPlanned = isFrontierNode(selectedChild ? target : selectedNode);
      const currentExpanded = inspSide === "right" ? compareExpanded : expanded;

      return h(
        "aside",
        { className: "mm-inspector", key: JSON.stringify([inspSide, inspGraph.mapKey, selectedNode.id, selectedChild?.id]), "aria-label": "Object inspector" },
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
                      compareMode
                        ? `${inspSide === "right" ? "Right" : "Left"} · ${inspGraph.mapKey} · ${selectedNode.toolLabel || targetTool.name}`
                        : selectedNode.toolLabel || targetTool.name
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
                  onClick: () => copyAgentRef(inspGraph, selectedNode, selectedChild),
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
              compareMode &&
                relatedNodesList.length > 0 &&
                otherGraph &&
                h(
                  "div",
                  null,
                  h("div", { className: "mm-insp-section-title" }, `Related on ${otherGraph.title || otherGraph.mapKey}`),
                  h(
                    "div",
                    { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
                    relatedNodesList.map((rn) =>
                      h(
                        "button",
                        {
                          key: rn.id,
                          type: "button",
                          className: "mm-link-chip",
                          onClick: () => focusNodeOnSide(oppositeSide, rn.id),
                        },
                        h(ToolBadge, { toolId: rn.tool, small: true }),
                        h("span", null, rn.title),
                        h(StatusPill, { status: rn.status, compact: true })
                      )
                    )
                  )
                ),
              !selectedChild && evidence(inspGraph, selectedNode),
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
                      onClick: () => toggleExpandFor(inspSide, selectedNode.id),
                    },
                    currentExpanded[selectedNode.id]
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
                              onClick: () => focusNodeOnSide(inspSide, node.id),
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
                              onClick: () => focusNodeOnSide(inspSide, node.id),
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
                      toggleExpandFor(inspSide, selectedNode.id, true);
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
              canEdit &&
                h("textarea", {
                  className: "mm-textarea",
                  rows: 3,
                  placeholder: `Add optimization note or decision for ${target.title}…`,
                  value: draftNote,
                  onChange: (e) => setDraftNote(e.target.value),
                  onKeyDown: (e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void handleAddNote();
                  },
                }),
              canEdit &&
                h(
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
    // Render Full Business Map Workspace
    // -----------------------------------------------------------------------
    const savedAt = Date.parse(graph?.updatedAt);
    const savedDate = Number.isFinite(savedAt) ? new Date(savedAt).toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric",
    }) : null;
    const hasMultipleMaps = availableMaps.length > 1;
    const inspectorOpen = Boolean(debtQueueOpen || selectedEdgeId || selectedNode);
    const leftFitTrigger = graph
      ? JSON.stringify([compareMode, compareMode ? inspectorOpen : null, graph.businessId, graph.mapKey, route?.label || null, search, toolFilter])
      : null;
    const rightFitTrigger =
      compareMode && compareGraph
        ? JSON.stringify([compareMode, inspectorOpen, compareGraph.businessId, compareGraph.mapKey, search, toolFilter])
        : null;

    function renderPaneBar(side) {
      const isRight = side === "right";
      const paneGraph = isRight ? compareGraph : graph;
      const paneKey = isRight ? compareMapKey || "" : mapKey;
      const paneCounts = isRight ? compareCounts : counts;
      const scalePct = isRight ? rightScalePct : leftScalePct;
      const expandableIds = isRight ? rightExpandableIds : leftExpandableIds;
      const anyCollapsed = isRight ? rightAnyCollapsed : leftAnyCollapsed;
      const toggleAll = isRight ? toggleExpandAllRight : toggleExpandAllLeft;
      const ctrlRef = isRight ? rightControllerRef : leftControllerRef;
      const onSelectKey = isRight ? handleSelectRightMap : handleSelectLeftMap;
      const isActivePane = activeSide === side;

      return h(
        "div",
        {
          className: "mm-pane-bar",
          "data-active-pane": isActivePane,
          onClick: () => setActiveSide(side),
        },
        h(
          "div",
          { className: "mm-pane-left" },
          h("span", { className: "mm-pane-tag" }, isRight ? "Right" : "Left"),
          h(
            "select",
            {
              className: "mm-map-select",
              "aria-label": isRight ? "Right map view" : "Left map view",
              value: paneKey,
              onChange: (e) => onSelectKey(e.target.value),
            },
            availableMaps.map((m) =>
              h("option", { key: m.mapKey, value: m.mapKey }, m.title)
            )
          ),
          paneGraph
            ? h("span", { className: "mm-illum-pill", title: "Saved map revision" }, `Rev ${paneGraph.revision ?? 0}`)
            : null,
          paneGraph
            ? h("span", { className: "mm-pane-meta" }, `${paneCounts.nodes} cards · ${paneGraph.edges?.length || 0} links`)
            : null
        ),
        h(
          "div",
          { className: "mm-pane-controls" },
          expandableIds.length > 0
            ? h(
                "button",
                { type: "button", className: "mm-btn", onClick: toggleAll },
                anyCollapsed ? "Expand" : "Collapse"
              )
            : null,
          h(
            "button",
            {
              type: "button",
              className: "mm-btn mm-btn-icon",
              onClick: () => ctrlRef.current?.zoomBy(0.86),
              title: isRight ? "Zoom out right map" : "Zoom out left map",
              "aria-label": isRight ? "Zoom out right map" : "Zoom out left map",
            },
            h(SvgIcon, { paths: "M5 12h14", size: 12 })
          ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              onClick: () => ctrlRef.current?.fitToView(),
              title: isRight ? "Fit right map to view" : "Fit left map to view",
              style: { minWidth: 46, fontVariantNumeric: "tabular-nums" },
            },
            `${scalePct}%`
          ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn mm-btn-icon",
              onClick: () => ctrlRef.current?.zoomBy(1.16),
              title: isRight ? "Zoom in right map" : "Zoom in left map",
              "aria-label": isRight ? "Zoom in right map" : "Zoom in left map",
            },
            h(SvgIcon, { paths: ["M12 5v14", "M5 12h14"], size: 12 })
          ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              onClick: () => handleOpenFullView(paneKey),
              title: "Open this map full screen",
            },
            "Full view"
          )
        )
      );
    }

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
              h("span", { className: "mm-title" }, compareMode ? "Side-by-side compare" : graph?.title || "Business Map"),
              (!graph?.title?.startsWith((businessName || businessId) + " · ") || compareMode) && h("span", { className: "mm-mono-chip" }, businessName || businessId),
              !canEdit && h("span", { className: "mm-mono-chip" }, "View only"),
              !compareMode && frontierSummary.total > 0
                ? h(
                    "span",
                    { className: "mm-illum-pill", title: "Saved map revision" },
                    `Rev ${graph?.revision ?? 0}`
                  )
                : null
            ),
            h(
              "div",
              { className: "mm-sub" },
              compareMode
                ? `${graph?.title || mapKey} vs ${compareGraph?.title || compareMapKey || "…"}`
                : loading && !graph
                ? "Loading live map from Platform Control…"
                : route
                ? [`${route.steps.length} steps`, savedDate && "Saved " + savedDate, "Select → for a handoff or ? for a gap"].filter(Boolean).join(" · ")
                : [`${counts.nodes} cards · ${counts.children} details · ${graph?.edges?.length || 0} links`, graph?.persisted === false ? "Starter map" : savedDate && "Saved " + savedDate].filter(Boolean).join(" · ")
            )
          ),
          hasMultipleMaps
            ? h(
                "div",
                { className: "mm-map-switcher" },
                !compareMode &&
                  h(
                    "select",
                    {
                      className: "mm-map-select",
                      "aria-label": "Map view",
                      value: mapKey,
                      onChange: (e) => handleSelectLeftMap(e.target.value),
                    },
                    availableMaps.map((m) =>
                      h("option", { key: m.mapKey, value: m.mapKey }, m.title)
                    )
                  ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "mm-btn",
                    "data-active": compareMode,
                    "aria-pressed": compareMode,
                    onClick: handleToggleCompare,
                    title: compareMode ? "Return to single map view" : "Compare two map views side by side",
                  },
                  h(SvgIcon, {
                    paths: [
                      "M4 5m0 2a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-12a2 2 0 0 1-2-2z",
                      "M12 5v14",
                    ],
                    size: 13,
                  }),
                  compareMode ? "Single view" : "Side by side"
                ),
                compareMode &&
                  h(
                    "button",
                    {
                      type: "button",
                      className: "mm-btn",
                      onClick: handleSwapCompare,
                      title: "Swap left and right map views",
                    },
                    "Swap"
                  )
              )
            : null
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
                "aria-selected": !route && mode === m.id,
                className: "mm-seg-btn",
                "data-active": !route && mode === m.id,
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
              onChange: (e) => {
                setPath(null);
                setSearch(e.target.value);
              },
              onKeyDown: (e) => {
                if (e.key === "Enter") {
                  const ctrl = activeSide === "right" && compareMode ? rightControllerRef.current : leftControllerRef.current;
                  const first = ctrl?.visibleNodes?.[0];
                  if (first) focusNodeOnSide(compareMode ? activeSide : "left", first.id);
                }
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
          !compareMode && leftExpandableIds.length > 0
            ? h(
                "button",
                { type: "button", className: "mm-btn", onClick: toggleExpandAllLeft },
                leftAnyCollapsed ? "Expand all" : "Collapse all"
              )
            : null,
          !compareMode &&
            h(
              "button",
              {
                type: "button",
                className: "mm-btn mm-btn-icon",
                onClick: () => leftControllerRef.current?.zoomBy(0.86),
                title: "Zoom out",
              },
              h(SvgIcon, { paths: "M5 12h14", size: 13 })
            ),
          !compareMode &&
            h(
              "button",
              {
                type: "button",
                className: "mm-btn",
                onClick: () => leftControllerRef.current?.fitToView(),
                title: "Fit the entire map to view",
                style: { minWidth: 54, fontVariantNumeric: "tabular-nums" },
              },
              `${leftScalePct}%`
            ),
          !compareMode &&
            h(
              "button",
              {
                type: "button",
                className: "mm-btn mm-btn-icon",
                onClick: () => leftControllerRef.current?.zoomBy(1.16),
                title: "Zoom in",
              },
              h(SvgIcon, { paths: ["M12 5v14", "M5 12h14"], size: 13 })
            ),
          canEdit &&
            graph &&
            h(
              "button",
              {
                type: "button",
                className: "mm-btn",
                disabled: syncing,
                onClick: () => void handleSyncConnections(compareMode ? activeSide : "left"),
                title: "Sync Black 4 connections and warehouse data to this map",
              },
              syncing ? "Syncing…" : "Sync connections"
            ),
          h(
            "button",
            {
              type: "button",
              className: "mm-btn",
              disabled: loading || compareLoading,
              onClick: () => {
                void loadMap(businessId, mapKey, { preserveSelection: true });
                if (compareMode && compareMapKey) {
                  void loadCompareMap(businessId, compareMapKey, { preserveExpanded: true });
                }
              },
              title: "Reload the latest saved map",
            },
            loading || compareLoading ? "Loading…" : "Refresh"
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
                onClick: () => {
                  setPath(null);
                  setToolFilter((curr) => (curr === toolId ? "all" : toolId));
                },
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
              compareMode
                ? "Click any card on either side to inspect & highlight counterparts"
                : "Click any system or handoff to inspect · Drag to pan · Scroll to zoom"
            )
          : null
      ),

      !compareMode &&
        routes.length > 0 &&
        h(
          "nav",
          { className: "mm-route", "aria-label": "Business paths" },
          h(
            "select",
            {
              "aria-label": "Trace a path",
              value: route?.label || "",
              onChange: (e) => {
                const next = routes.find((r) => r.label === e.target.value);
                clearScope();
                setPath(next?.label || null);
                setDebtQueueOpen(false);
                setSelectedEdgeId(null);
                setMode("all");
                setUserFocused(false);
                setExpanded({});
                setSelected(next ? { nodeId: next.steps[0].id } : null);
                setInspectorTab("overview");
              },
            },
            h("option", { value: "" }, "All paths"),
            routes.map((r) => h("option", { key: r.label, value: r.label }, r.label))
          ),
          !route && h("span", null, "Choose a path to follow the handoffs."),
          route?.steps.map((node, i, steps) => {
            const link = i && graph.edges?.find((e) => edgeFrom(e) === steps[i - 1].id && edgeTo(e) === node.id);
            return h(
              React.Fragment,
              { key: node.id },
              i > 0 &&
                (link
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "mm-handoff",
                        title: link.summary || link.label,
                        "aria-pressed": selectedEdgeId === link.id,
                        "aria-label": "Inspect handoff to " + node.title,
                        onClick: () => focusEdgeOnSide("left", link.id),
                      },
                      link.kind === "gap" || normalizeStatus(link.status) === "planned" || isFrontierNode(node) ? "?" : "→"
                    )
                  : h("span", { title: "No direct link recorded" }, "⋯")),
              h(
                "button",
                {
                  type: "button",
                  className: "mm-step",
                  "aria-pressed": selected?.nodeId === node.id,
                  onClick: () => focusNodeOnSide("left", node.id),
                },
                node.attributes["Short label"] || node.title
              )
            );
          })
        ),

      // Workspace Split: Single Canvas or Side-by-Side Compare Grid + Inspector Drawer
      h(
        "div",
        { className: "mm-workspace", "data-compare": compareMode },
        compareMode
          ? h(
              "div",
              { className: "mm-compare-grid", "aria-label": "Side-by-side map comparison" },
              h(
                "section",
                { className: "mm-compare-pane", "aria-label": "Left map pane" },
                renderPaneBar("left"),
                h(MapCanvasSurface, {
                  graph,
                  loading,
                  route: null,
                  mode,
                  toolFilter,
                  search,
                  selected: activeSide === "left" ? selected : null,
                  selectedEdgeId: activeSide === "left" ? selectedEdgeId : null,
                  userFocused: activeSide === "left" && userFocused,
                  expanded,
                  relatedIds: activeSide === "right" ? relatedOnOther : null,
                  compactHud: true,
                  fitTrigger: leftFitTrigger,
                  controllerRef: leftControllerRef,
                  onScalePercentChange: setLeftScalePct,
                  onSelectNode: handleSelectNodeOn("left"),
                  onSelectEdge: handleSelectEdgeOn("left"),
                  onToggleExpand: (id, force) => toggleExpandFor("left", id, force),
                  onClearFocus: handleClearFocus,
                  onClearScope: clearScope,
                })
              ),
              h(
                "section",
                { className: "mm-compare-pane", "aria-label": "Right map pane" },
                renderPaneBar("right"),
                h(MapCanvasSurface, {
                  graph: compareGraph,
                  loading: compareLoading,
                  route: null,
                  mode,
                  toolFilter,
                  search,
                  selected: activeSide === "right" ? selected : null,
                  selectedEdgeId: activeSide === "right" ? selectedEdgeId : null,
                  userFocused: activeSide === "right" && userFocused,
                  expanded: compareExpanded,
                  relatedIds: activeSide === "left" ? relatedOnOther : null,
                  compactHud: true,
                  fitTrigger: rightFitTrigger,
                  controllerRef: rightControllerRef,
                  onScalePercentChange: setRightScalePct,
                  onSelectNode: handleSelectNodeOn("right"),
                  onSelectEdge: handleSelectEdgeOn("right"),
                  onToggleExpand: (id, force) => toggleExpandFor("right", id, force),
                  onClearFocus: handleClearFocus,
                  onClearScope: clearScope,
                })
              )
            )
          : h(MapCanvasSurface, {
              graph,
              loading,
              route,
              mode,
              toolFilter,
              search,
              selected,
              selectedEdgeId,
              userFocused,
              expanded,
              relatedIds: null,
              compactHud: false,
              fitTrigger: leftFitTrigger,
              controllerRef: leftControllerRef,
              onScalePercentChange: setLeftScalePct,
              onSelectNode: handleSelectNodeOn("left"),
              onSelectEdge: handleSelectEdgeOn("left"),
              onToggleExpand: (id, force) => toggleExpandFor("left", id, force),
              onClearFocus: handleClearFocus,
              onClearScope: clearScope,
            }),

        renderInspector()
      )
    );
  }

  ctx.pages.register({
    id: "map",
    title: "Business Map",
    primary: true,
    layout: "workspace",
    component: MoneyMapPage,
  });
}
