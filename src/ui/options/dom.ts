// Tiny DOM helpers for the options page.

type Attrs = Record<string, string | number | boolean | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (key in el && typeof (el as unknown as Record<string, unknown>)[key] !== 'function') {
      (el as unknown as Record<string, unknown>)[key] = value;
    } else {
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of children) if (child) el.append(child);
  return el;
}

export function button(label: string, onClick: () => void, attrs: Attrs = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', ...attrs }, label);
  b.addEventListener('click', onClick);
  return b;
}

/** A text input bound to a getter/setter. `onCommit` runs on change (blur or Enter), `onEdit` on every keystroke. */
export function textInput(
  value: string,
  path: string,
  onEdit: (value: string) => void,
  attrs: Attrs = {},
  onCommit?: (value: string) => void,
): HTMLInputElement {
  const input = h('input', { type: 'text', value, spellcheck: false, autocomplete: 'off', ...attrs });
  input.dataset.path = path;
  input.addEventListener('input', () => onEdit(input.value));
  if (onCommit) input.addEventListener('change', () => onCommit(input.value));
  return input;
}
