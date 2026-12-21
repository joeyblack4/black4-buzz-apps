// Buzz-token-native scoped CSS for the Business Map canvas & inspector.
// Inherits Buzz's light and dark theme variables automatically.

export const MONEY_MAP_CSS = `
.mm-root {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--surface-base, #f6f6f7);
  color: var(--text-standard, #18181b);
  font-family: inherit;
  user-select: none;
}
.mm-state-shell {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  text-align: center;
  user-select: text;
}
.mm-state-card {
  max-width: 440px;
  padding: 20px 22px;
  border-radius: 14px;
  background: var(--surface-panel, #ffffff);
  border: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  box-shadow: 0 2px 10px rgba(0,0,0,0.05);
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
  text-align: left;
}
.mm-topbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  background: var(--surface-panel, #ffffff);
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  z-index: 20;
  flex-wrap: wrap;
}
.mm-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.mm-brand-mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-inset, rgba(128,128,128,0.08));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  color: var(--text-standard, #18181b);
  flex-shrink: 0;
}
.mm-title {
  font-size: 14px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--text-standard);
  line-height: 1.2;
}
.mm-sub {
  font-size: 11.5px;
  color: var(--text-metadata, var(--text-subtle));
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mm-biz-select {
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.22));
  background: var(--surface-inset, rgba(128,128,128,0.08));
  color: var(--text-standard);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  outline: none;
}
.mm-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--surface-inset, rgba(128,128,128,0.08));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.14));
}
.mm-seg-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--text-subtle, #71717a);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 11px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, box-shadow 120ms ease;
  white-space: nowrap;
}
.mm-seg-btn:hover {
  color: var(--text-standard);
}
.mm-seg-btn[data-active="true"] {
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard);
  box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 0 0 1px var(--border-standard, rgba(128,128,128,0.16));
}
.mm-controls {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}
.mm-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.mm-search {
  width: 185px;
  height: 30px;
  padding: 0 26px 0 28px;
  border-radius: 999px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.22));
  background: var(--surface-inset, rgba(128,128,128,0.07));
  color: var(--text-standard);
  font-family: inherit;
  font-size: 12px;
  outline: none;
  transition: border-color 120ms ease, background 120ms ease, width 160ms ease;
}
.mm-search:focus {
  width: 225px;
  background: var(--surface-panel, #ffffff);
  border-color: var(--border-focus, var(--text-standard));
}
.mm-search-icon {
  position: absolute;
  left: 9px;
  color: var(--text-metadata, #71717a);
  pointer-events: none;
  display: flex;
}
.mm-search-clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--text-metadata);
  cursor: pointer;
  padding: 2px;
  display: flex;
  border-radius: 999px;
}
.mm-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.22));
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease;
  white-space: nowrap;
}
.mm-btn:hover:not(:disabled) {
  background: var(--surface-inset, rgba(128,128,128,0.1));
  border-color: var(--border-prominent, rgba(128,128,128,0.35));
}
.mm-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.mm-btn[data-active="true"] {
  background: var(--surface-inverse, #18181b);
  color: var(--text-inverse, #ffffff);
  border-color: transparent;
}
.mm-btn-icon {
  width: 30px;
  padding: 0;
}
.mm-banner {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 16px;
  font-size: 12px;
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.14));
}
.mm-banner[data-tone="info"] {
  background: color-mix(in srgb, var(--accent-9, #5f55fa) 8%, var(--surface-panel, #ffffff));
  color: var(--text-standard);
}
.mm-banner[data-tone="error"] {
  background: rgba(239, 68, 68, 0.1);
  color: var(--text-danger, #dc2626);
}
.mm-filterbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 16px;
  background: var(--surface-base, #f6f6f7);
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.14));
  overflow-x: auto;
  z-index: 15;
}
.mm-tool-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
}
.mm-tool-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 6px;
  border-radius: 999px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  background: var(--surface-panel, #ffffff);
  color: var(--text-subtle, #71717a);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 120ms ease;
  white-space: nowrap;
}
.mm-tool-chip:hover {
  color: var(--text-standard);
  border-color: var(--border-prominent);
}
.mm-tool-chip[data-active="true"] {
  color: var(--text-standard);
  border-color: var(--border-focus, var(--text-standard));
  box-shadow: 0 1px 2px rgba(0,0,0,0.06);
}
.mm-workspace {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  overflow: hidden;
}
.mm-canvas-viewport {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  cursor: grab;
  background-color: var(--surface-inset, #f3f3f5);
}
.mm-canvas-viewport[data-panning="true"] {
  cursor: grabbing;
}
.mm-world {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.mm-stage-col {
  position: absolute;
  top: 16px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface-panel, #ffffff) 42%, transparent);
  border: 1px dashed var(--border-standard, rgba(128,128,128,0.18));
  pointer-events: none;
}
.mm-stage-header {
  padding: 11px 16px 8px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}
.mm-stage-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-standard);
  letter-spacing: -0.01em;
  line-height: 1.25;
}
.mm-stage-sub {
  font-size: 10.5px;
  color: var(--text-metadata);
  line-height: 1.25;
}
.mm-node {
  position: absolute;
  border-radius: 13px;
  background: var(--surface-panel, #ffffff);
  border: 1px solid var(--border-standard, rgba(128,128,128,0.2));
  box-shadow: 0 1px 3px rgba(0,0,0,0.05), 0 4px 12px rgba(0,0,0,0.03);
  cursor: pointer;
  transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease, opacity 180ms ease;
  overflow: hidden;
}
.mm-node:hover {
  border-color: var(--border-prominent, rgba(128,128,128,0.4));
  box-shadow: 0 4px 16px rgba(0,0,0,0.09);
  z-index: 6;
}
.mm-node[data-selected="true"] {
  border-color: var(--accent-9, #5f55fa);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-9, #5f55fa) 24%, transparent), 0 8px 24px rgba(0,0,0,0.1);
  z-index: 8;
}
.mm-node[data-dimmed="true"] {
  opacity: 0.28;
}
.mm-node[data-planned="true"],
.mm-node[data-frontier="true"] {
  border-style: dashed;
  border-color: var(--border-prominent, rgba(148,163,184,0.52));
  background:
    repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 6px,
      rgba(148, 163, 184, 0.1) 6px,
      rgba(148, 163, 184, 0.1) 12px
    ),
    color-mix(in srgb, var(--surface-panel, #ffffff) 88%, var(--surface-inset, #f1f5f9));
}
.mm-node[data-risk="true"] {
  border-color: rgba(239, 68, 68, 0.48);
  background: color-mix(in srgb, #ef4444 4.5%, var(--surface-panel, #ffffff));
}
.mm-node[data-attention="true"] {
  border-color: rgba(245, 158, 11, 0.46);
}
.mm-node-metrics {
  display: flex;
  flex-wrap: nowrap;
  gap: 5px;
  margin-top: 8px;
  overflow: hidden;
}
.mm-metric-chip {
  font-family: var(--font-system-mono, ui-monospace, SFMono-Regular, monospace);
  font-size: 10px;
  font-weight: 500;
  color: var(--text-standard);
  background: var(--surface-inset, rgba(128,128,128,0.09));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.16));
  padding: 2px 6px;
  border-radius: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 132px;
}
.mm-mode-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 5px;
  padding: 0 5px;
  height: 16px;
  min-width: 16px;
  border-radius: 999px;
  font-family: var(--font-system-mono, ui-monospace, SFMono-Regular, monospace);
  font-size: 10px;
  font-weight: 600;
  background: var(--surface-inset, rgba(128,128,128,0.14));
  color: var(--text-subtle);
}
.mm-mode-count[data-tone="risk"] {
  background: rgba(239, 68, 68, 0.14);
  color: var(--text-danger, #dc2626);
}
.mm-illum-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  background: rgba(34, 197, 94, 0.11);
  color: var(--text-success, #16a34a);
  border: 1px solid rgba(34, 197, 94, 0.25);
  white-space: nowrap;
}
.mm-edge-pill {
  cursor: pointer;
  pointer-events: auto;
}
.mm-frontier-callout {
  padding: 11px 12px;
  border-radius: 11px;
  border: 1px dashed var(--border-prominent, rgba(148,163,184,0.5));
  background:
    repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 6px,
      rgba(148, 163, 184, 0.08) 6px,
      rgba(148, 163, 184, 0.08) 12px
    ),
    var(--surface-inset, rgba(128,128,128,0.06));
  font-size: 12.5px;
  line-height: 1.48;
  color: var(--text-standard);
}
.mm-debt-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 11px;
  border-radius: 10px;
  background: var(--surface-inset, rgba(128,128,128,0.06));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.16));
  border-left: 3px solid #ef4444;
  cursor: pointer;
  text-align: left;
  transition: border-color 120ms ease, background 120ms ease;
}
.mm-debt-card[data-status="attention"] {
  border-left-color: #f59e0b;
}
.mm-debt-card[data-status="retiring"] {
  border-left-color: #f97316;
}
.mm-debt-card:hover {
  border-color: var(--accent-9, #5f55fa);
  background: var(--surface-panel, #ffffff);
}
.mm-node-body {
  padding: 12px 13px 11px;
}
.mm-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.mm-node-tool {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.mm-tool-badge {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid transparent;
}
.mm-tool-badge-sm {
  width: 18px;
  height: 18px;
}
.mm-node-tool-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-metadata, var(--text-subtle));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mm-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
  flex-shrink: 0;
  border: 1px solid transparent;
}
.mm-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex-shrink: 0;
}
.mm-node-title {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-standard);
  line-height: 1.28;
  letter-spacing: -0.01em;
  margin-bottom: 3px;
}
.mm-node-sub {
  font-size: 11.5px;
  color: var(--text-subtle);
  line-height: 1.35;
}
.mm-node-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
}
.mm-mono-chip {
  font-family: var(--font-system-mono, ui-monospace, SFMono-Regular, monospace);
  font-size: 10.5px;
  color: var(--text-metadata);
  background: var(--surface-inset, rgba(128,128,128,0.08));
  padding: 2px 6px;
  border-radius: 6px;
  max-width: 195px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mm-note-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-warning, #b45309);
  background: rgba(245, 158, 11, 0.14);
  padding: 2px 6px;
  border-radius: 999px;
}
.mm-expand-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 13px;
  background: var(--surface-inset, rgba(128,128,128,0.05));
  border-top: 1px solid var(--border-standard, rgba(128,128,128,0.14));
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-subtle);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}
.mm-expand-bar:hover {
  background: var(--surface-inset-subtle, rgba(128,128,128,0.1));
  color: var(--text-standard);
}
.mm-children-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 9px 10px;
  background: var(--surface-inset, rgba(128,128,128,0.04));
  border-top: 1px solid var(--border-standard, rgba(128,128,128,0.12));
}
.mm-child-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 9px;
  background: var(--surface-panel, #ffffff);
  border: 1px solid var(--border-standard, rgba(128,128,128,0.16));
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease, transform 120ms ease;
}
.mm-child-row:hover {
  border-color: var(--border-prominent, rgba(128,128,128,0.38));
}
.mm-child-row[data-selected="true"] {
  border-color: var(--accent-9, #5f55fa);
  box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--accent-9, #5f55fa) 24%, transparent);
}
.mm-child-copy {
  flex: 1 1 auto;
  min-width: 0;
}
.mm-child-title {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-standard);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.25;
}
.mm-child-meta {
  font-size: 10.5px;
  color: var(--text-metadata);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.25;
}
@keyframes mm-dash {
  to { stroke-dashoffset: -24; }
}
.mm-edge-flow {
  animation: mm-dash 1.1s linear infinite;
}
.mm-hud-bottom {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  z-index: 14;
  pointer-events: none;
}
.mm-hud-card {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-radius: 12px;
  background: var(--surface-popover, var(--surface-panel, #ffffff));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.2));
  box-shadow: var(--shadow-sm, 0 4px 16px rgba(0,0,0,0.08));
  font-size: 11.5px;
  color: var(--text-subtle);
}
.mm-minimap {
  pointer-events: auto;
  width: 176px;
  height: 104px;
  border-radius: 12px;
  background: var(--surface-popover, var(--surface-panel, #ffffff));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.2));
  box-shadow: var(--shadow-sm, 0 4px 16px rgba(0,0,0,0.08));
  overflow: hidden;
  cursor: pointer;
}
.mm-inspector {
  flex: 0 0 388px;
  width: 388px;
  max-width: 44vw;
  display: flex;
  flex-direction: column;
  background: var(--surface-panel, #ffffff);
  border-left: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  z-index: 18;
  min-height: 0;
  user-select: text;
}
.mm-insp-head {
  flex: 0 0 auto;
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.16));
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mm-insp-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.mm-insp-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.mm-insp-section-title {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-metadata);
  margin-bottom: 6px;
}
.mm-insp-group {
  border-radius: 12px;
  background: var(--surface-inset, rgba(128,128,128,0.06));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.14));
  overflow: hidden;
}
.mm-insp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.1));
}
.mm-insp-row:last-child {
  border-bottom: none;
}
.mm-insp-key {
  color: var(--text-subtle);
  flex-shrink: 0;
}
.mm-insp-val {
  color: var(--text-standard);
  font-weight: 500;
  text-align: right;
  word-break: break-word;
}
.mm-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 9px;
  background: var(--surface-panel, #ffffff);
  border: 1px solid var(--border-standard, rgba(128,128,128,0.18));
  color: var(--text-standard);
  font-size: 12px;
  cursor: pointer;
  transition: border-color 120ms ease;
}
.mm-link-chip:hover {
  border-color: var(--accent-9, #5f55fa);
}
.mm-textarea {
  width: 100%;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.22));
  background: var(--surface-inset, rgba(128,128,128,0.06));
  color: var(--text-standard);
  font-family: inherit;
  font-size: 12.5px;
  padding: 8px 10px;
  resize: vertical;
  outline: none;
}
.mm-textarea:focus {
  background: var(--surface-panel, #ffffff);
  border-color: var(--border-focus, var(--text-standard));
}
.mm-note-card {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--surface-inset, rgba(128,128,128,0.06));
  border: 1px solid var(--border-standard, rgba(128,128,128,0.14));
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.mm-route, .mm-jumps {
  display:flex; align-items:center; gap:5px; flex-wrap:wrap;
}
.mm-route {
  flex:none; max-height:18vh; overflow:auto; padding:8px 14px;
  border-bottom:1px solid var(--border-standard,#ddd);
  background:var(--surface-panel,#fff);
}
.mm-route button,.mm-route select {
  appearance:auto; background:transparent; color:inherit; cursor:pointer;
  font:inherit; font-size:12px; font-weight:500; padding:5px 7px;
  border:1px solid transparent; border-radius:6px; max-width:100%;
}
.mm-route select {border-color:var(--border-standard,#ddd); margin-right:5px}
.mm-route option {background:var(--surface-panel,#fff);color:var(--text-standard,#18181b)}
.mm-route .mm-handoff {color:var(--text-link,#347cca);font-weight:700}
.mm-route button:hover,.mm-route button[aria-pressed=true] {
  background:color-mix(in srgb,var(--accent-9,#3278dd) 13%,transparent);
  border-color:var(--accent-9,#3278dd);
}
.mm-evidence,.mm-decision {display:grid;gap:9px;font-size:13px;line-height:1.45;overflow-wrap:anywhere}
.mm-evidence > div:not(.mm-jumps) {display:grid;grid-template-columns:28% 1fr;gap:10px}
.mm-evidence strong,.mm-decision small {display:block;font-size:12px;color:var(--text-subtle,#616974);font-weight:500}
.mm-evidence {padding-bottom:14px;border-bottom:1px solid var(--border-standard,#ddd)}
.mm-decision {margin-bottom:14px}

.mm-step-number {color:var(--text-link,#3073c4); font-size:13px; font-variant-numeric:tabular-nums}
.mm-canvas-viewport[data-tracing="true"] .mm-node-title {font-size:16px;font-weight:600;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mm-canvas-viewport[data-tracing="true"] .mm-node-sub {font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mm-map-switcher {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.mm-map-select {
  height: 30px;
  max-width: 240px;
  padding: 0 26px 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border-standard, rgba(128,128,128,0.22));
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  outline: none;
  text-overflow: ellipsis;
}
.mm-map-select:hover,
.mm-map-select:focus {
  border-color: var(--border-focus, var(--text-standard));
}
.mm-map-select option {
  background: var(--surface-panel, #ffffff);
  color: var(--text-standard, #18181b);
}
.mm-compare-grid {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 1px;
  background: var(--border-standard, rgba(128,128,128,0.22));
  overflow: hidden;
}
@media (max-width: 900px) {
  .mm-compare-grid {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }
}
.mm-compare-pane {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--surface-base, #f6f6f7);
}
.mm-pane-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  background: var(--surface-panel, #ffffff);
  border-bottom: 1px solid var(--border-standard, rgba(128,128,128,0.16));
  flex-wrap: wrap;
  z-index: 16;
}
.mm-pane-bar[data-active-pane="true"] {
  box-shadow: inset 0 -2px 0 var(--accent-9, #5f55fa);
}
.mm-pane-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex-wrap: wrap;
}
.mm-pane-tag {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--surface-inset, rgba(128,128,128,0.1));
  color: var(--text-subtle);
  flex-shrink: 0;
}
.mm-pane-bar[data-active-pane="true"] .mm-pane-tag {
  background: color-mix(in srgb, var(--accent-9, #5f55fa) 14%, transparent);
  color: var(--accent-9, #5f55fa);
}
.mm-pane-meta {
  font-size: 11px;
  color: var(--text-metadata, var(--text-subtle));
  white-space: nowrap;
}
.mm-pane-controls {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.mm-pane-controls .mm-btn {
  height: 26px;
  font-size: 11.5px;
  padding: 0 8px;
}
.mm-pane-controls .mm-btn-icon {
  width: 26px;
  padding: 0;
}
.mm-pane-bar .mm-map-select {
  height: 26px;
  max-width: 220px;
  font-size: 11.5px;
}
.mm-pane-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--surface-base, #f6f6f7) 75%, transparent);
  color: var(--text-subtle);
  font-size: 12.5px;
  z-index: 19;
  pointer-events: none;
}
.mm-workspace[data-compare="true"] .mm-inspector {
  flex: 0 0 332px;
  width: 332px;
  max-width: 34vw;
}
.mm-node[data-related="true"] {
  border-color: var(--accent-9, #5f55fa);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-9, #5f55fa) 22%, transparent), 0 6px 18px rgba(0,0,0,0.08);
  z-index: 7;
}
.mm-related-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent-9, #5f55fa) 14%, transparent);
  color: var(--accent-9, #5f55fa);
}
`;
