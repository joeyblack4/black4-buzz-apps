// Pure dynamic swimlane layout engine for Business Map.
// Driven entirely by the map's data-defined `lanes[]` — works for any business model.

export const CARD_W = 282;
export const COL_GAP = 126;
export const COL_PAD_X = 16;
export const COL_TOP = 64;
export const ROW_GAP = 24;
export const BASE_CARD_H = 122;
export const METRICS_ROW_H = 26;
export const EXPAND_BAR_H = 31;
export const CHILD_ROW_H = 44;
export const CHILD_GAP = 5;
export const CHILDREN_PAD_Y = 18;

export function bezierPath(x1, y1, x2, y2) {
  const dx = Math.max(46, Math.abs(x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

/**
 * Route an edge cleanly between two positioned boxes without crossing intermediate cards
 * or colliding edge pills on opposite diagonals.
 */
export function routeEdgeGeometry(fromBox, toBox) {
  const colDelta = (toBox.col ?? 0) - (fromBox.col ?? 0);
  const rowDelta = (toBox.row ?? 0) - (fromBox.row ?? 0);

  if (colDelta === 0) {
    const down = toBox.y > fromBox.y;
    if (Math.abs(rowDelta) > 1) {
      // Skip-row vertical edge: arc cleanly around the right gutter of the column
      const sx = fromBox.x + fromBox.w;
      const sy = fromBox.y + Math.min(fromBox.h, 128) * 0.72;
      const ex = toBox.x + toBox.w;
      const ey = toBox.y + Math.min(toBox.h, 128) * 0.5;
      const bow = 64;
      return {
        d: `M ${sx} ${sy} C ${sx + bow} ${sy + 18}, ${ex + bow} ${ey - 18}, ${ex} ${ey}`,
        endX: ex,
        endY: ey,
        labelX: sx + bow * 0.84,
        labelY: toBox.y - 12,
      };
    }
    const sx = fromBox.x + fromBox.w * 0.5;
    const sy = down ? fromBox.y + fromBox.h : fromBox.y;
    const ex = toBox.x + toBox.w * 0.5;
    const ey = down ? toBox.y : toBox.y + toBox.h;
    return {
      d: `M ${sx} ${sy} L ${ex} ${ey}`,
      endX: ex,
      endY: ey,
      labelX: sx,
      labelY: (sy + ey) / 2,
    };
  }

  if (colDelta < 0) {
    // Backward loop curving cleanly underneath
    const sx = fromBox.x + fromBox.w * 0.45;
    const sy = fromBox.y + fromBox.h;
    const ex = toBox.x + toBox.w * 0.55;
    const ey = toBox.y + toBox.h;
    const drop = 44 + Math.abs(colDelta) * 14;
    return {
      d: `M ${sx} ${sy} C ${sx} ${sy + drop}, ${ex} ${ey + drop}, ${ex} ${ey}`,
      endX: ex,
      endY: ey,
      labelX: (sx + ex) / 2,
      labelY: Math.max(sy, ey) + drop * 0.72,
    };
  }

  if (colDelta > 1 && rowDelta === 0) {
    // Multi-column horizontal skip: arc cleanly above the cards
    const sx = fromBox.x + fromBox.w;
    const sy = fromBox.y + 22;
    const ex = toBox.x;
    const ey = toBox.y + 22;
    const lift = -46;
    return {
      d: `M ${sx} ${sy} C ${sx + 90} ${sy + lift}, ${ex - 90} ${ey + lift}, ${ex} ${ey}`,
      endX: ex,
      endY: ey,
      labelX: (sx + ex) / 2,
      labelY: sy + lift * 0.72,
    };
  }

  const sx = fromBox.x + fromBox.w;
  const sy = fromBox.y + Math.min(fromBox.h, 128) * 0.5;
  const ex = toBox.x;
  const ey = toBox.y + Math.min(toBox.h, 128) * 0.5;
  const t = Math.abs(rowDelta) >= 2 ? 0.28 : rowDelta !== 0 ? 0.74 : 0.5;
  const tx = rowDelta === 0 ? 0.5 : 0.58;
  return {
    d: bezierPath(sx, sy, ex, ey),
    endX: ex,
    endY: ey,
    labelX: sx + (ex - sx) * tx,
    labelY: sy + (ey - sy) * t,
  };
}

/**
 * Compute node boxes, expanded child port anchors, and lane column geometry
 * from any ordered list of lanes + nodes.
 */
export function computeLayout(lanes, nodes, expandedMap = {}) {
  const positions = new Map();
  const childPorts = new Map();
  const stageBoxes = [];
  let maxH = 620;

  const sortedLanes = [...(Array.isArray(lanes) ? lanes : [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Ensure nodes referencing an unlisted lane still appear in a fallback lane rather than vanishing.
  const knownLaneIds = new Set(sortedLanes.map((l) => l.id));
  const orphanNodes = (Array.isArray(nodes) ? nodes : []).filter((n) => !knownLaneIds.has(n.laneId || n.stage));
  const effectiveLanes = orphanNodes.length > 0
    ? [...sortedLanes, { id: "__other", title: "Other Systems", subtitle: "Unassigned lane", order: sortedLanes.length }]
    : sortedLanes;

  effectiveLanes.forEach((lane, laneIndex) => {
    const laneNodes = (Array.isArray(nodes) ? nodes : [])
      .filter((n) => {
        const lid = n.laneId || n.stage;
        return lane.id === "__other" ? !knownLaneIds.has(lid) : lid === lane.id;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const colX = 28 + laneIndex * (CARD_W + COL_GAP + COL_PAD_X * 2);
    let curY = COL_TOP + 16;

    laneNodes.forEach((node, rowIndex) => {
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;
      const isExpanded = hasChildren && Boolean(expandedMap[node.id]);
      const subtitleLines = node.subtitle && node.subtitle.length > 42 ? 2 : 1;
      const hasMetrics = Array.isArray(node.metrics) && node.metrics.length > 0;
      const headerH = BASE_CARD_H + (subtitleLines > 1 ? 14 : 0) + (hasMetrics ? METRICS_ROW_H : 0);
      let h = headerH + (hasChildren ? EXPAND_BAR_H : 0);

      if (isExpanded) {
        const listTop = curY + headerH + EXPAND_BAR_H + 9;
        node.children.forEach((child, idx) => {
          const cy = listTop + idx * (CHILD_ROW_H + CHILD_GAP) + CHILD_ROW_H / 2;
          childPorts.set(child.id, {
            parentId: node.id,
            xOut: colX + COL_PAD_X + CARD_W,
            xIn: colX + COL_PAD_X,
            y: cy,
          });
        });
        h += CHILDREN_PAD_Y + node.children.length * CHILD_ROW_H + Math.max(0, node.children.length - 1) * CHILD_GAP;
      }

      positions.set(node.id, {
        col: laneIndex,
        row: rowIndex,
        x: colX + COL_PAD_X,
        y: curY,
        w: CARD_W,
        h,
        isExpanded,
      });

      curY += h + ROW_GAP;
    });

    const colHeight = Math.max(500, curY + 12);
    maxH = Math.max(maxH, colHeight + 48);
    stageBoxes.push({
      lane,
      x: colX,
      y: 16,
      w: CARD_W + COL_PAD_X * 2,
      h: colHeight,
      count: laneNodes.length,
    });
  });

  const laneCount = Math.max(1, effectiveLanes.length);
  const totalW = 28 + laneCount * (CARD_W + COL_GAP + COL_PAD_X * 2) - COL_GAP + 110;
  return { positions, childPorts, stageBoxes, worldW: totalW, worldH: maxH };
}

// Lay a single trace out in reading order, wrapping down at the end of each
// row. Keep the full swimlanes for branches and the integration inventory.
export function traceLayout(nodes, expanded, columns = 3) {
  const layout = computeLayout([], nodes, expanded);
  const cols = Math.max(1, Math.min(columns, nodes.length));
  let y = 18;
  for (let i=0; i<nodes.length; i+=cols) {
    const row = i / cols;
    let height = 0;
    nodes.slice(i, i+cols).forEach((node, j) => {
      const box = layout.positions.get(node.id);
      const col = row % 2 ? cols-1-j : j;
      const x = 16 + col * (CARD_W+62);
      if (box.isExpanded) for (const child of node.children) {
        const port = layout.childPorts.get(child.id);
        if (port) {
          port.y += y-box.y;
          port.xOut += x-box.x;
          port.xIn += x-box.x;
        }
      }
      Object.assign(box,{x,y,col,row,step:i+j+1});
      height = Math.max(height,box.h);
    });
    y += height + 42;
  }
  return {...layout, stageBoxes:[], worldW:cols*(CARD_W+62)-30, worldH:y};
}

export function traceEdge(a,b) {
  const vertical = a.col === b.col;
  const forward = b.col > a.col;
  const x = a.x + (vertical ? a.w/2 : forward ? a.w : 0);
  const y = a.y + (vertical ? a.h : 60);
  const endX = b.x + (vertical ? b.w/2 : forward ? 0 : b.w);
  const endY = b.y + (vertical ? 0 : 60);
  return {d:`M ${x} ${y} L ${endX} ${endY}`, endX,endY,
    labelX:(x+endX)/2,labelY:(y+endY)/2,arrow:vertical ? "↓" : forward ? "→" : "←"};
}
