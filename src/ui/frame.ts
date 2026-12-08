/** Viewport frame for dangerous stages. Colour comes from the `--stage-color` variable on the root. */
export function createFrame(parent: HTMLElement) {
  const el = document.createElement('div');
  el.className = 'frame';
  el.hidden = true;
  parent.append(el);
  return {
    update(visible: boolean) {
      el.hidden = !visible;
    },
  };
}
