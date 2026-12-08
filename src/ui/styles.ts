// CSS for everything mounted in the content script's shadow root.
export const LATCH_CSS = /* css */ `
:host {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 0 !important;
  height: 0 !important;
  z-index: 2147483647 !important;
  overflow: visible !important;
}
:host([hidden]) { display: none !important; }
@media print { :host { display: none !important; } }

* { box-sizing: border-box; }

.frame {
  position: fixed;
  inset: 0;
  border: 4px solid var(--stage-color);
  pointer-events: none;
}
.frame[hidden] { display: none; }

.anchor {
  position: fixed;
  top: 0;
  left: 50%;
  /* --offset is the dragged position (px from the centre), set by latch.ts. */
  transform: translateX(calc(-50% + var(--offset, 0px)));
  display: flex;
  flex-direction: column;
  align-items: center;
  font: 600 11px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #111827;
}

.latch {
  all: unset;
  cursor: pointer;
  background: var(--stage-color);
  color: var(--stage-text);
  padding: 2px 10px 3px;
  border-radius: 0 0 8px 8px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
  white-space: nowrap;
  max-width: 40vw;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.02em;
  user-select: none;
  touch-action: none;
  transition: padding 120ms ease, font-size 120ms ease, height 120ms ease, width 120ms ease;
}
.dragging .latch { cursor: grabbing; }
.latch:hover, .latch:focus-visible, .open .latch {
  font-size: 13px;
  padding: 4px 16px 5px;
}
.latch:focus-visible { outline: 2px solid var(--stage-text); outline-offset: -4px; }

/* Colour-only strip until hovered, focused or open. */
.strip .latch:not(:hover):not(:focus-visible) {
  width: 64px;
  height: 4px;
  padding: 0;
  font-size: 0;
  border-radius: 0 0 3px 3px;
}
.strip.open .latch { width: auto; height: auto; padding: 4px 16px 5px; font-size: 13px; }

.menu {
  margin-top: 6px;
  width: 280px;
  max-height: min(70vh, 480px);
  display: flex;
  flex-direction: column;
  background: #ffffff;
  color: #111827;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.2);
  overflow: hidden;
  font-weight: 400;
  font-size: 13px;
}
.menu[hidden] { display: none; }
.filter {
  all: unset;
  margin: 8px;
  padding: 6px 8px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font: inherit;
}
.filter:focus { border-color: #2563eb; outline: 1px solid #2563eb; }
.list { overflow-y: auto; padding: 0 0 6px; }
.section {
  padding: 8px 12px 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #6b7280;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}
.item[hidden] { display: none; }
.item.active { background: #e5edff; }
.item:hover { background: #f3f4f6; }
.item.active:hover { background: #dbe5ff; }
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; background: var(--dot); }
.name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tick { width: 12px; flex: none; color: #2563eb; font-weight: 700; }
.empty { padding: 6px 12px; color: #6b7280; font-style: italic; }
.footer { border-top: 1px solid #e5e7eb; }

@media (prefers-color-scheme: dark) {
  .menu { background: #1f2937; color: #f3f4f6; border-color: #374151; }
  .filter { border-color: #4b5563; }
  .item.active { background: #1e3a8a; }
  .item:hover { background: #374151; }
  .item.active:hover { background: #1e40af; }
  .footer { border-color: #374151; }
  .tick { color: #93c5fd; }
}
`;
