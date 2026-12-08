// The "use Firefox Sync" toggle (ADR step 9).
import type { Config } from '../../src/core/config';
import { getSyncedConfig, getUseSync, setUseSync } from '../../src/storage';
import { button, h } from '../../src/ui/options/dom';

interface SyncDeps {
  /** True while the form has unsaved edits; the toggle is disabled then, because it swaps the config. */
  locked(): boolean;
  /** The config currently in use on this device. */
  current(): Config;
  notify(text: string, error?: boolean): void;
  onChange(): void;
}

function summary(config: Config): string {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  return `${n(config.envs.length, 'env')}, ${n(config.services.length, 'service')}, ${n(config.rules.length, 'rule')}`;
}

export function createSync({ locked, current, notify, onChange }: SyncDeps) {
  let useSync = false;
  let busy = false;
  // Set while asking which config to keep: the one already in sync differs from this device's.
  let conflict: Config | undefined;

  async function refresh() {
    useSync = await getUseSync();
    onChange();
  }

  async function apply(on: boolean, keep?: 'local' | 'sync') {
    busy = true;
    conflict = undefined;
    onChange();
    try {
      await setUseSync(on, { keep });
      notify(on ? 'Sync is on. The config is now kept in Firefox Sync.' : 'Sync is off. The config is kept on this device.');
    } catch (error) {
      // E.g. the config is larger than storage.sync allows per item.
      notify(`Could not change sync — ${(error as Error).message}`, true);
    } finally {
      busy = false;
      await refresh();
    }
  }

  async function turnOn() {
    busy = true;
    onChange();
    const synced = await getSyncedConfig();
    busy = false;
    if (synced && JSON.stringify(synced) !== JSON.stringify(current())) {
      conflict = synced;
      onChange();
    } else {
      await apply(true, 'local');
    }
  }

  return {
    refresh,
    section(): HTMLElement {
      const checkbox = h('input', { type: 'checkbox', checked: useSync || conflict !== undefined });
      checkbox.disabled = busy || conflict !== undefined || locked();
      checkbox.addEventListener('change', () => void (checkbox.checked ? turnOn() : apply(false)));

      const choice =
        conflict &&
        h(
          'div',
          { className: 'choice' },
          h(
            'p',
            {},
            `Firefox Sync already holds a different config (${summary(conflict)}). This device has ${summary(current())}. Which one should be used?`,
          ),
          h(
            'div',
            { className: 'row' },
            button("Keep this device's", () => void apply(true, 'local'), { className: 'primary' }),
            button('Use the synced one', () => void apply(true, 'sync')),
            button('Cancel', () => {
              conflict = undefined;
              onChange();
            }),
          ),
        );

      return h(
        'section',
        {},
        h('h2', {}, 'Sync'),
        h(
          'p',
          { className: 'hint' },
          'Keep the config in Firefox Sync so it is the same on every device signed in to your Firefox account. Latch positions and site access stay per device.',
        ),
        h('label', { className: 'check' }, checkbox, 'Sync the config across devices'),
        locked() ? h('p', { className: 'muted' }, 'Save or cancel your edits to change this.') : null,
        choice,
      );
    },
  };
}
