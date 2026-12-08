import type { Config } from '../core/config';
import { buildMenu, matchesFilter, type LinkItem } from '../core/menu';
import type { Match } from '../core/rules';
import type { Latch } from './latch';

export interface MenuDeps {
  latch: Latch;
  /** The shadow host, used to tell clicks inside the UI from clicks on the page. */
  host: HTMLElement;
  /** Current state; read each time the menu renders. */
  state(): { config: Config; match: Match };
  addEnv(): Promise<void>;
  openOptions(): void;
}

interface Row {
  el: HTMLElement;
  /** Text used for filtering; undefined rows are never filtered out. */
  filterText?: string;
  activate(event?: KeyboardEvent): void;
}

export function createMenu({ latch, host, state, addEnv, openOptions }: MenuDeps) {
  const panel = document.createElement('div');
  panel.className = 'menu';
  panel.hidden = true;
  panel.setAttribute('role', 'menu');

  const filter = document.createElement('input');
  filter.className = 'filter';
  filter.type = 'text';
  filter.placeholder = 'Filter envs and services…';
  filter.setAttribute('aria-label', 'Filter');
  filter.autocomplete = 'off';
  filter.spellcheck = false;

  const list = document.createElement('div');
  list.className = 'list';
  panel.append(filter, list);
  latch.anchor.append(panel);

  let rows: Row[] = [];
  let active = -1;

  const visibleRows = () => rows.filter((r) => !r.el.hidden);

  function setActive(row: Row | undefined) {
    rows.forEach((r) => r.el.classList.toggle('active', r === row));
    active = row ? rows.indexOf(row) : -1;
    row?.el.scrollIntoView({ block: 'nearest' });
  }

  function linkRow(item: LinkItem): Row {
    const a = document.createElement('a');
    a.className = 'item';
    a.href = item.href;
    a.setAttribute('role', 'menuitem');
    const tick = document.createElement('span');
    tick.className = 'tick';
    tick.textContent = item.current ? '✓' : '';
    a.append(tick);
    if (item.color) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.setProperty('--dot', item.color);
      a.append(dot);
    }
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = item.label;
    a.append(name);
    return {
      el: a,
      filterText: item.label,
      activate(event) {
        if (event && (event.metaKey || event.ctrlKey)) window.open(item.href, '_blank', 'noopener');
        else location.assign(item.href);
      },
    };
  }

  function actionRow(label: string, action: () => void): Row {
    const el = document.createElement('div');
    el.className = 'item';
    el.setAttribute('role', 'menuitem');
    el.tabIndex = -1;
    const tick = document.createElement('span');
    tick.className = 'tick';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = label;
    el.append(tick, name);
    el.addEventListener('click', action);
    return { el, activate: action };
  }

  function section(title: string, items: LinkItem[]) {
    const heading = document.createElement('div');
    heading.className = 'section';
    heading.textContent = title;
    list.append(heading);
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'None configured — add some in Options';
      list.append(empty);
      return;
    }
    for (const item of items) {
      const row = linkRow(item);
      rows.push(row);
      list.append(row.el);
    }
  }

  function render() {
    const { config, match } = state();
    const model = buildMenu(config, match, location.href);
    list.replaceChildren();
    rows = [];
    if (model.envs) section('ENVS', model.envs);
    if (model.services) section('SERVICES', model.services);

    const footer = document.createElement('div');
    footer.className = 'footer';
    if (model.addEnv) {
      const row = actionRow(`Add ${match.stage} · ${match.project} to config`, () => {
        void addEnv();
      });
      rows.push(row);
      footer.append(row.el);
    }
    const options = actionRow('Options…', () => {
      close();
      openOptions();
    });
    rows.push(options);
    footer.append(options.el);
    list.append(footer);
    applyFilter();
  }

  function applyFilter() {
    for (const row of rows) {
      if (row.filterText !== undefined) row.el.hidden = !matchesFilter(row.filterText, filter.value);
    }
    const first = visibleRows().find((r) => r.filterText !== undefined);
    setActive(filter.value ? first : undefined);
  }

  function move(delta: number) {
    const visible = visibleRows();
    if (visible.length === 0) return;
    const current = active >= 0 ? visible.indexOf(rows[active]!) : -1;
    const next = current < 0 ? (delta > 0 ? 0 : visible.length - 1) : (current + delta + visible.length) % visible.length;
    setActive(visible[next]);
  }

  filter.addEventListener('input', applyFilter);
  filter.addEventListener('keydown', (event) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Enter': {
        event.preventDefault();
        const row = rows[active] ?? visibleRows().find((r) => r.filterText !== undefined);
        row?.activate(event);
        break;
      }
      case 'Escape':
        event.preventDefault();
        close();
        latch.button.focus();
        break;
    }
  });
  list.addEventListener('mousemove', (event) => {
    const el = (event.target as Element).closest('.item');
    const row = rows.find((r) => r.el === el);
    if (row && rows[active] !== row) setActive(row);
  });

  const onPointerDown = (event: PointerEvent) => {
    if (!event.composedPath().includes(host)) close();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  };

  function open() {
    if (!panel.hidden) return;
    filter.value = '';
    render();
    panel.hidden = false;
    latch.setOpen(true);
    filter.focus();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    latch.setOpen(false);
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeyDown, true);
  }

  return {
    open,
    close,
    toggle: () => (panel.hidden ? open() : close()),
    /** Re-renders an open menu, keeping the filter text, e.g. after a config change. */
    refresh() {
      if (!panel.hidden) render();
    },
  };
}
