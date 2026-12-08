import { clampOffset, isDrag } from '../core/drag';
import type { LatchView } from '../core/view';

export interface Latch {
  /** The positioned container; the menu is mounted inside it, below the pill. */
  anchor: HTMLElement;
  button: HTMLButtonElement;
  update(view: LatchView): void;
  setOpen(open: boolean): void;
  /** Sets the horizontal offset from the centre (px), as stored. It is clamped to the viewport when shown. */
  setOffset(offset: number): void;
  destroy(): void;
}

export interface LatchOptions {
  onClick(): void;
  /** Called with the new offset when a drag ends. */
  onDragEnd(offset: number): void;
}

/**
 * The pill at the top centre. Stage colours are set as CSS variables on `root` so the frame shares them.
 * A press that moves less than the drag threshold is a click; a longer move drags the latch along the top edge.
 */
export function createLatch(root: HTMLElement, { onClick, onDragEnd }: LatchOptions): Latch {
  const anchor = document.createElement('div');
  anchor.className = 'anchor';
  const button = document.createElement('button');
  button.className = 'latch';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  anchor.append(button);
  root.append(anchor);

  // `offset` is what the user chose; `shown` is that, clamped to the current viewport.
  let offset = 0;
  let shown = 0;
  const apply = () => {
    shown = clampOffset(offset, document.documentElement.clientWidth || window.innerWidth, button.offsetWidth);
    anchor.style.setProperty('--offset', `${shown}px`);
  };

  let press: { pointerId: number; x: number; y: number; start: number; dragging: boolean } | undefined;
  let suppressClick = false;

  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, start: shown, dragging: false };
  });
  button.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const dx = event.clientX - press.x;
    if (!press.dragging) {
      if (!isDrag(dx, event.clientY - press.y)) return;
      press.dragging = true;
      button.setPointerCapture(event.pointerId);
      anchor.classList.add('dragging');
    }
    offset = press.start + dx;
    apply();
  });
  const endPress = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const dragged = press.dragging;
    press = undefined;
    if (!dragged) return;
    anchor.classList.remove('dragging');
    offset = shown;
    onDragEnd(offset);
    // The click that follows a drag must not open the menu.
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
  };
  button.addEventListener('pointerup', endPress);
  button.addEventListener('pointercancel', endPress);
  button.addEventListener('click', (event) => {
    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    onClick();
  });
  window.addEventListener('resize', apply);

  return {
    anchor,
    button,
    update(view) {
      root.style.setProperty('--stage-color', view.color);
      root.style.setProperty('--stage-text', view.textColor);
      button.textContent = view.label;
      button.title = `Env Latch: ${view.label}${view.knownStage ? '' : ' (stage not in config)'} — drag to move`;
      anchor.classList.toggle('strip', view.collapsedStyle === 'strip');
      apply();
    },
    setOpen(open) {
      anchor.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
    },
    setOffset(next) {
      if (press?.dragging) return;
      offset = next;
      apply();
    },
    destroy() {
      window.removeEventListener('resize', apply);
    },
  };
}
