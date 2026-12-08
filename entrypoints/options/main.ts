import './style.css';
import { cloneConfig, ConfigError, DEFAULT_CONFIG, migrate, validate, type Config } from '../../src/core/config';
import { loadConfig, saveConfig, watchConfig } from '../../src/storage';
import { button, h } from '../../src/ui/options/dom';
import {
  displayEditor,
  envsEditor,
  rulesEditor,
  servicesEditor,
  stagesEditor,
  type EditorContext,
} from '../../src/ui/options/editors';
import { createAccess } from './access';
import { createSync } from './sync';

const app = document.querySelector<HTMLElement>('#app')!;

let saved: Config = cloneConfig(DEFAULT_CONFIG);
let draft: Config = cloneConfig(DEFAULT_CONFIG);

// The form is read-only until the user clicks Edit; Save or Cancel locks it again.
let editing = false;

const status = h('p', { className: 'status', role: 'status' });
const editButton = button('Edit', () => setEditing(true), { className: 'primary' });
const saveButton = button('Save', () => save(), { className: 'primary' });
const cancelButton = button('Cancel', () => {
  draft = cloneConfig(saved);
  setEditing(false);
  notify('Changes discarded.');
});
const exportButton = button('Export…', exportConfig);
const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
fileInput.addEventListener('change', () => void importConfig());
const importButton = button('Import…', () => fileInput.click());
const resetButton = button('Reset to defaults', () => {
  draft = cloneConfig(DEFAULT_CONFIG);
  setEditing(true);
  notify('Defaults loaded. Save to apply.');
});
// A disabled <fieldset> disables every control inside it natively.
const form = h('fieldset', { className: 'form', disabled: true });
// Per-browser settings (site access, sync). They act at once, so they live outside the locked form.
const extras = h('div', { className: 'extras' });

const access = createAccess(() => render());
const sync = createSync({
  locked: () => editing,
  current: () => saved,
  notify: (text, error) => notify(text, error),
  onChange: () => renderExtras(),
});

app.append(
  h(
    'header',
    {},
    h('h1', {}, 'Env Latch'),
    h(
      'div',
      { className: 'toolbar' },
      editButton,
      saveButton,
      cancelButton,
      exportButton,
      importButton,
      resetButton,
      fileInput,
    ),
    status,
  ),
  form,
  extras,
);

function setEditing(on: boolean) {
  editing = on;
  form.disabled = !on;
  document.body.classList.toggle('editing', on);
  editButton.hidden = on;
  saveButton.hidden = !on;
  cancelButton.hidden = !on;
  message = undefined;
  render();
}

let message: { text: string; error?: boolean } | undefined;

function isDirty(): boolean {
  return JSON.stringify(draft) !== JSON.stringify(saved);
}

function validationError(): ConfigError | undefined {
  try {
    validate(draft);
    return undefined;
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
}

function notify(text: string, error = false) {
  message = { text, error };
  updateStatus();
}

/** Updates the status line, buttons and invalid-field marks without touching the form. */
function updateStatus() {
  const error = validationError();
  const dirty = isDirty();
  saveButton.disabled = !dirty || error !== undefined;
  exportButton.disabled = error !== undefined;

  for (const el of form.querySelectorAll('.invalid')) el.classList.remove('invalid');
  if (error) {
    const path = error.message.split(':')[0] ?? '';
    // Mark the field itself, or every field under the failing object (e.g. a duplicate env row).
    for (const el of form.querySelectorAll<HTMLElement>('[data-path]')) {
      const p = el.dataset.path!;
      if (p === path || p.startsWith(`${path}.`)) el.classList.add('invalid');
    }
    status.textContent = `Not saved — ${error.message}`;
    status.className = 'status error';
  } else if (message) {
    status.textContent = message.text;
    status.className = `status${message.error ? ' error' : ''}`;
  } else if (!editing) {
    status.textContent = 'Locked. Click Edit to make changes.';
    status.className = 'status';
  } else {
    status.textContent = dirty ? 'Unsaved changes.' : 'Editing. No changes yet.';
    status.className = 'status';
  }
}

const ctx: EditorContext = {
  get draft() {
    return draft;
  },
  edited() {
    message = undefined;
    updateStatus();
  },
  changed() {
    message = undefined;
    render();
  },
  access: (hostTemplate) => access.note(hostTemplate),
};

function renderExtras() {
  extras.replaceChildren(access.section(saved.rules), sync.section());
}

function render() {
  const focusedPath = (document.activeElement as HTMLElement | null)?.dataset?.path;
  form.replaceChildren(
    stagesEditor(ctx),
    envsEditor(ctx),
    servicesEditor(ctx),
    displayEditor(ctx),
    rulesEditor(ctx),
  );
  if (focusedPath) form.querySelector<HTMLElement>(`[data-path="${CSS.escape(focusedPath)}"]`)?.focus();
  renderExtras();
  updateStatus();
}

// Not async on purpose: the permission request must happen synchronously inside the click.
function save() {
  let valid: Config;
  try {
    valid = validate(draft);
  } catch (error) {
    notify(`Not saved — ${(error as Error).message}`, true);
    return;
  }
  const missing = access.missing(valid.rules);
  const granted = access.request(missing);
  void (async () => {
    try {
      await saveConfig(valid);
    } catch (error) {
      notify(`Not saved — ${(error as Error).message}`, true);
      return;
    }
    saved = cloneConfig(valid);
    draft = cloneConfig(valid);
    setEditing(false);
    if (missing.length > 0 && !(await granted)) {
      notify(`Saved, but site access was not granted for ${missing.join(', ')}. Those rules stay inactive until you grant it under Site access.`, true);
    } else {
      notify('Saved. Open tabs update right away.');
    }
    await access.refresh();
  })();
}

function exportConfig() {
  const config = validate(draft);
  const blob = new Blob([`${JSON.stringify(config, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: 'env-latch-config.json' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importConfig() {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    notify(`Import failed — ${file.name} is not valid JSON: ${(error as Error).message}`, true);
    return;
  }
  try {
    draft = migrate(data);
  } catch (error) {
    notify(`Import failed — ${(error as Error).message}`, true);
    return;
  }
  setEditing(true);
  notify(`Imported ${file.name}. Review and Save to apply.`);
}

window.addEventListener('beforeunload', (event) => {
  if (isDirty()) event.preventDefault();
});

void (async () => {
  saved = await loadConfig();
  draft = cloneConfig(saved);
  setEditing(false);
  await Promise.all([access.refresh(), sync.refresh()]);
  watchConfig((next) => {
    // Another tab saved (or a page added an env). Take it over unless there are unsaved edits here.
    const dirty = editing && isDirty();
    saved = next;
    if (!dirty) {
      draft = cloneConfig(next);
      render();
    } else {
      notify('The config was changed elsewhere. Save overwrites it; Cancel loads it.');
    }
  });
})();
