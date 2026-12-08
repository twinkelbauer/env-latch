// Horizontal latch position. Pure logic: no browser APIs, no wxt imports.

/** Pointer movement (px) below which a press on the latch counts as a click, not a drag. */
export const DRAG_THRESHOLD = 4;

/** True once the pointer has moved far enough from where it was pressed to count as a drag. */
export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD;
}

/**
 * Clamps an offset from the horizontal centre so a latch `width` px wide stays
 * fully inside a viewport `viewportWidth` px wide. Returns 0 when it cannot fit.
 */
export function clampOffset(offset: number, viewportWidth: number, width: number): number {
  const max = Math.max(0, (viewportWidth - width) / 2);
  if (!Number.isFinite(offset)) return 0;
  return Math.round(Math.min(max, Math.max(-max, offset)));
}

/** Storage key for a latch offset: per service, or per rule when the page has no service. */
export function offsetKey(match: { service?: string; rule: { id: string } }): string {
  return match.service ?? `rule:${match.rule.id}`;
}
