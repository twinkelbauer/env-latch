import { NEUTRAL_COLOR, PARTS, type Config, type Part } from '../../core/config';
import { readableTextColor } from '../../core/color';
import { renderLabel } from '../../core/label';
import { templateParts } from '../../core/rules';
import { findStage } from '../../core/view';
import { button, h, textInput } from './dom';

export interface EditorContext {
  draft: Config;
  /** A value changed; re-validate without re-rendering (keeps focus while typing). */
  edited(): void;
  /** The structure changed (rows added, removed, moved, renamed); re-render the form. */
  changed(): void;
  /** Site-access note for a rule's host template; undefined when there is nothing to say. */
  access?(hostTemplate: string): { text: string; inactive: boolean } | undefined;
}

function section(title: string, hint: string, ...content: Node[]): HTMLElement {
  return h('section', {}, h('h2', {}, title), h('p', { className: 'hint' }, hint), ...content);
}

/** Moves `list[from]` to index `to`, in place. */
export function moveItem<T>(list: T[], from: number, to: number): void {
  if (from === to || to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item!);
}

/** Drag handle plus ↑/↓ buttons for row `i` of `list`. */
function reorderControls<T>(list: T[], i: number, ctx: EditorContext, what: string) {
  const move = (to: number) => {
    moveItem(list, i, to);
    ctx.changed();
  };
  const handle = h('span', { className: 'handle', title: `Drag to reorder ${what}`, 'aria-hidden': 'true' }, '⠿');
  const up = button('↑', () => move(i - 1), { className: 'icon', title: 'Move up', 'aria-label': `Move ${what} up`, disabled: i === 0 });
  const down = button('↓', () => move(i + 1), {
    className: 'icon',
    title: 'Move down',
    'aria-label': `Move ${what} down`,
    disabled: i === list.length - 1,
  });
  return { handle, up, down };
}

// Index of the row being dragged; rows of other lists ignore the drop.
let dragging: { list: unknown[]; index: number } | undefined;

/** Lets `row` be dragged by `handle` and accept drops from rows of the same list. */
function makeDraggable<T>(row: HTMLElement, handle: HTMLElement, list: T[], i: number, ctx: EditorContext) {
  // Only the handle starts a drag, so text in the inputs can still be selected.
  handle.addEventListener('pointerdown', () => (row.draggable = true));
  handle.addEventListener('pointerup', () => (row.draggable = false));
  row.addEventListener('dragstart', (event) => {
    dragging = { list, index: i };
    event.dataTransfer?.setData('text/plain', String(i));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    row.classList.add('dragging');
  });
  row.addEventListener('dragend', () => {
    row.draggable = false;
    row.classList.remove('dragging');
    dragging = undefined;
  });
  row.addEventListener('dragover', (event) => {
    if (dragging?.list !== list) return;
    event.preventDefault();
    const rect = row.getBoundingClientRect();
    const below = event.clientY > rect.top + rect.height / 2;
    row.classList.toggle('drop-before', !below);
    row.classList.toggle('drop-after', below);
  });
  row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after'));
  row.addEventListener('drop', (event) => {
    if (dragging?.list !== list) return;
    event.preventDefault();
    const after = row.classList.contains('drop-after');
    row.classList.remove('drop-before', 'drop-after');
    const from = dragging.index;
    let to = after ? i + 1 : i;
    if (from < to) to -= 1;
    dragging = undefined;
    if (from !== to) {
      moveItem(list, from, to);
      ctx.changed();
    }
  });
}

function removeButton(onClick: () => void, what: string) {
  return button('✕', onClick, { className: 'icon', title: `Remove ${what}`, 'aria-label': `Remove ${what}` });
}

export function stagesEditor(ctx: EditorContext): HTMLElement {
  const { draft } = ctx;
  const rows = draft.stages.map((stage, i) => {
    const color = h('input', { type: 'color', value: stage.color, title: 'Colour' });
    color.dataset.path = `stages[${i}].color`;
    color.addEventListener('input', () => {
      stage.color = color.value;
      ctx.edited();
    });
    const frame = h('input', { type: 'checkbox', checked: stage.frame });
    frame.dataset.path = `stages[${i}].frame`;
    frame.addEventListener('change', () => {
      stage.frame = frame.checked;
      ctx.edited();
    });
    const name = textInput(
      stage.name,
      `stages[${i}].name`,
      (v) => {
        stage.name = v;
        ctx.edited();
      },
      { placeholder: 'e.g. prod', 'aria-label': 'Stage name' },
    );
    // Envs follow a renamed stage.
    let before = stage.name;
    name.addEventListener('change', () => {
      for (const env of draft.envs) if (env.stage === before) env.stage = stage.name;
      before = stage.name;
      ctx.changed();
    });
    return h(
      'div',
      { className: 'row' },
      name,
      color,
      h('label', { className: 'check' }, frame, 'frame'),
      removeButton(() => {
        draft.stages.splice(i, 1);
        ctx.changed();
      }, `stage ${stage.name}`),
    );
  });
  return section(
    'Stages',
    'Colour and frame per stage. Envs inherit them. "frame" draws a border around the whole page.',
    ...rows,
    button('Add stage', () => {
      draft.stages.push({ name: '', color: NEUTRAL_COLOR, frame: false });
      ctx.changed();
    }),
  );
}

export function envsEditor(ctx: EditorContext): HTMLElement {
  const { draft } = ctx;
  const rows = draft.envs.map((env, i) => {
    const select = h('select', { 'aria-label': 'Stage' });
    select.dataset.path = `envs[${i}].stage`;
    const names = draft.stages.map((s) => s.name);
    if (!names.includes(env.stage)) names.unshift(env.stage);
    for (const name of names) select.append(h('option', { value: name, selected: name === env.stage }, name || '(unnamed)'));
    select.addEventListener('change', () => {
      env.stage = select.value;
      ctx.changed();
    });
    const dot = h('span', { className: 'dot' });
    dot.style.background = findStage(draft, env.stage)?.color ?? NEUTRAL_COLOR;
    const { handle, up, down } = reorderControls(draft.envs, i, ctx, `env ${env.stage} ${env.project}`);
    const row = h(
      'div',
      { className: 'row' },
      handle,
      dot,
      select,
      textInput(
        env.project,
        `envs[${i}].project`,
        (v) => {
          env.project = v;
          ctx.edited();
        },
        { placeholder: 'project, e.g. shop', 'aria-label': 'Project' },
      ),
      up,
      down,
      removeButton(() => {
        draft.envs.splice(i, 1);
        ctx.changed();
      }, `env ${env.stage} ${env.project}`),
    );
    makeDraggable(row, handle, draft.envs, i, ctx);
    return row;
  });
  return section(
    'Envs',
    'Each env is a stage plus a project. They are listed under ENVS in the switcher, in this order. Drag ⠿ or use ↑ ↓ to reorder.',
    ...rows,
    button('Add env', () => {
      draft.envs.push({ stage: draft.stages[0]?.name ?? '', project: '' });
      ctx.changed();
    }),
  );
}

export function servicesEditor(ctx: EditorContext): HTMLElement {
  const { draft } = ctx;
  const rows = draft.services.map((service, i) =>
    h(
      'div',
      { className: 'row' },
      textInput(
        service,
        `services[${i}]`,
        (v) => {
          draft.services[i] = v;
          ctx.edited();
        },
        { placeholder: 'e.g. argocd', 'aria-label': 'Service' },
      ),
      removeButton(() => {
        draft.services.splice(i, 1);
        ctx.changed();
      }, `service ${service}`),
    ),
  );
  return section(
    'Services',
    'One list for all envs. They are listed under SERVICES in the switcher.',
    ...rows,
    button('Add service', () => {
      draft.services.push('');
      ctx.changed();
    }),
  );
}

function nextRuleId(config: Config): string {
  let n = config.rules.length + 1;
  while (config.rules.some((r) => r.id === `rule-${n}`)) n++;
  return `rule-${n}`;
}

export function rulesEditor(ctx: EditorContext): HTMLElement {
  const { draft } = ctx;
  const rows = draft.rules.map((rule, i) => {
    const defaults = PARTS.map((part: Part) => {
      const inTemplate = templateParts(rule.hostTemplate).includes(part);
      return textInput(
        rule.defaults?.[part] ?? '',
        `rules[${i}].defaults.${part}`,
        (v) => {
          rule.defaults = { ...rule.defaults, [part]: v };
          if (!v) delete rule.defaults[part];
          if (Object.keys(rule.defaults).length === 0) delete rule.defaults;
          ctx.edited();
        },
        {
          className: 'small',
          placeholder: `${part}${inTemplate ? ' (from host)' : ''}`,
          disabled: inTemplate && !rule.defaults?.[part],
          title: inTemplate ? `{${part}} comes from the host name` : `Fixed ${part} for this rule`,
          'aria-label': `Default ${part}`,
        },
      );
    });
    const move = (delta: number) => {
      const [r] = draft.rules.splice(i, 1);
      draft.rules.splice(i + delta, 0, r!);
      ctx.changed();
    };
    const access = ctx.access?.(rule.hostTemplate);
    return h(
      'div',
      { className: 'rule' },
      h(
        'div',
        { className: 'row' },
        textInput(
          rule.hostTemplate,
          `rules[${i}].hostTemplate`,
          (v) => {
            rule.hostTemplate = v;
            ctx.edited();
          },
          { className: 'wide mono', placeholder: '{service}.{stage}.{project}.example.com', 'aria-label': 'Host template' },
          () => ctx.changed(),
        ),
        button('↑', () => move(-1), { className: 'icon', title: 'Move up', disabled: i === 0 }),
        button('↓', () => move(1), { className: 'icon', title: 'Move down', disabled: i === draft.rules.length - 1 }),
        removeButton(() => {
          draft.rules.splice(i, 1);
          ctx.changed();
        }, `rule ${rule.hostTemplate}`),
      ),
      h('div', { className: 'row defaults' }, h('span', { className: 'muted' }, 'Fixed parts:'), ...defaults),
      access && h('p', { className: `access${access.inactive ? ' inactive' : ''}` }, access.text),
    );
  });
  return section(
    'URL rules',
    'Host templates, tried top to bottom; the first match wins. Each {stage}, {project} or {service} matches one part of the host name. Fixed parts fill in what the template lacks. Each domain also needs site access: Save asks for it, and Site access below shows what is granted.',
    ...rows,
    button('Add rule', () => {
      draft.rules.push({ id: nextRuleId(draft), hostTemplate: '' });
      ctx.changed();
    }),
  );
}

export function displayEditor(ctx: EditorContext): HTMLElement {
  const { draft } = ctx;
  const preview = h('span', { className: 'pill' });
  const sample = {
    stage: draft.envs[0]?.stage ?? draft.stages[0]?.name ?? 'prod',
    project: draft.envs[0]?.project ?? 'shop',
    service: draft.services[0] ?? 'argocd',
  };
  const updatePreview = () => {
    const color = findStage(draft, sample.stage)?.color ?? NEUTRAL_COLOR;
    preview.textContent = renderLabel(draft.labelTemplate, sample);
    preview.style.background = color;
    preview.style.color = readableTextColor(color);
  };
  updatePreview();

  const template = textInput(
    draft.labelTemplate,
    'labelTemplate',
    (v) => {
      draft.labelTemplate = v;
      updatePreview();
      ctx.edited();
    },
    { className: 'mono', 'aria-label': 'Label template' },
  );

  const radios = (['label', 'strip'] as const).map((style) => {
    const input = h('input', { type: 'radio', name: 'collapsedStyle', value: style, checked: draft.collapsedStyle === style });
    input.addEventListener('change', () => {
      draft.collapsedStyle = style;
      ctx.edited();
    });
    return h(
      'label',
      { className: 'check' },
      input,
      style === 'label' ? 'Small pill with the label' : 'Colour-only strip, label on hover',
    );
  });

  return section(
    'Display',
    'Label template: use {stage}, {project} and {service}. Anything else is shown as typed.',
    h('div', { className: 'row' }, template, h('span', { className: 'muted' }, 'Preview:'), preview),
    h('div', { className: 'row' }, h('span', { className: 'muted' }, 'At rest:'), ...radios),
  );
}
