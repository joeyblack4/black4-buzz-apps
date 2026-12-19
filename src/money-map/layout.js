// Pure dynamic swimlane layout engine for Money Map.
// Driven entirely by the map's data-defined `lanes[]` — works for any business model.

export const CARD_W = 278;
export const COL_GAP = 96;
export const COL_PAD_X = 16;
export const COL_TOP = 64;
export const ROW_GAP = 18;
export const BASE_CARD_H = 122;
export const EXPAND_BAR_H = 31;
export const CHILD_ROW_H = 44;
export const CHILD_GAP = 5;
export const CHILDREN_PAD_Y = 18;

export function bezierPath(x1, y1, x2, y2) {
  const dx = Math.max(46, Math.abs(x2 - x1) * 0.48);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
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

    for (const node of laneNodes) {
      const hasChildren = Array.isArray(node.children) && node.children.length > 0;
      const isExpanded = hasChildren && Boolean(expandedMap[node.id]);
      const subtitleLines = node.subtitle && node.subtitle.length > 42 ? 2 : 1;
      const headerH = BASE_CARD_H + (subtitleLines > 1 ? 14 : 0);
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
        x: colX + COL_PAD_X,
        y: curY,
        w: CARD_W,
        h,
        isExpanded,
      });

      curY += h + ROW_GAP;
    }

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
  const totalW = 28 + laneCount * (CARD_W + COL_GAP + COL_PAD_X * 2) - COL_GAP + 40;
  return { positions, childPorts, stageBoxes, worldW: totalW, worldH: maxH };
}
