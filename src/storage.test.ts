import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { cloneConfig, ConfigError, DEFAULT_CONFIG, type Config } from './core/config';
import {
  getLatchOffset,
  getSyncedConfig,
  getUseSync,
  loadConfig,
  saveConfig,
  setLatchOffset,
  setUseSync,
  watchConfig,
} from './storage';

const custom: Config = {
  ...cloneConfig(DEFAULT_CONFIG),
  envs: [{ stage: 'dev', project: 'shop' }],
  services: ['argocd', 'grafana'],
  labelTemplate: '{project}/{stage}',
};

beforeEach(() => {
  fakeBrowser.reset();
});

describe('config storage', () => {
  it('returns the defaults when nothing is stored', async () => {
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
  });

  it('round-trips a config', async () => {
    await saveConfig(custom);
    expect(await loadConfig()).toEqual(custom);
  });

  it('does not save an invalid config', async () => {
    const bad = { ...custom, envs: [{ stage: 'nope', project: 'x' }] };
    await expect(saveConfig(bad)).rejects.toThrow(ConfigError);
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
  });

  it('falls back to the defaults on invalid stored data without throwing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await fakeBrowser.storage.local.set({ config: { stages: 'garbage' } });
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
    await fakeBrowser.storage.local.set({ config: 42 });
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
  });

  it('migrates partial stored data', async () => {
    await fakeBrowser.storage.local.set({ config: { services: ['argocd'] } });
    expect(await loadConfig()).toEqual({ ...DEFAULT_CONFIG, services: ['argocd'] });
  });

  it('notifies watchers on save and stops after unwatch', async () => {
    const callback = vi.fn();
    const unwatch = watchConfig(callback);
    await saveConfig(custom);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(custom));
    unwatch();
    await saveConfig({ ...custom, services: [] });
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe('sync toggle', () => {
  const other: Config = { ...cloneConfig(DEFAULT_CONFIG), services: ['kibana'] };

  it('is off by default and uses storage.local', async () => {
    expect(await getUseSync()).toBe(false);
    await saveConfig(custom);
    expect((await fakeBrowser.storage.local.get('config')).config).toEqual(custom);
    expect((await fakeBrowser.storage.sync.get('config')).config).toBeUndefined();
  });

  it('turning it on copies the local config to sync, and saves go to sync', async () => {
    await saveConfig(custom);
    await setUseSync(true);
    expect(await getUseSync()).toBe(true);
    expect(await loadConfig()).toEqual(custom);
    expect((await fakeBrowser.storage.sync.get('config')).config).toEqual(custom);

    await saveConfig(other);
    expect((await fakeBrowser.storage.sync.get('config')).config).toEqual(other);
    expect((await fakeBrowser.storage.local.get('config')).config).toEqual(custom);
  });

  it('can keep the config that is already in sync', async () => {
    await saveConfig(custom);
    await fakeBrowser.storage.sync.set({ config: other });
    expect(await getSyncedConfig()).toEqual(other);
    await setUseSync(true, { keep: 'sync' });
    expect(await loadConfig()).toEqual(other);
  });

  it('keeps the local config when sync holds nothing valid', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await saveConfig(custom);
    await fakeBrowser.storage.sync.set({ config: { stages: 'garbage' } });
    expect(await getSyncedConfig()).toBeNull();
    await setUseSync(true, { keep: 'sync' });
    expect(await loadConfig()).toEqual(custom);
  });

  it('turning it off copies the synced config back to local', async () => {
    await saveConfig(custom);
    await setUseSync(true);
    await saveConfig(other);
    await setUseSync(false);
    expect(await getUseSync()).toBe(false);
    expect(await loadConfig()).toEqual(other);
    expect((await fakeBrowser.storage.local.get('config')).config).toEqual(other);
  });

  it('on and off never loses the config', async () => {
    await saveConfig(custom);
    for (let i = 0; i < 3; i++) {
      await setUseSync(true);
      expect(await loadConfig()).toEqual(custom);
      await setUseSync(false);
      expect(await loadConfig()).toEqual(custom);
    }
  });

  it('watchers follow the active area and fire when the toggle switches config', async () => {
    await saveConfig(custom);
    await fakeBrowser.storage.sync.set({ config: other });
    const callback = vi.fn();
    const unwatch = watchConfig(callback);

    await setUseSync(true, { keep: 'sync' });
    await vi.waitFor(() => expect(callback).toHaveBeenLastCalledWith(other));

    callback.mockClear();
    await fakeBrowser.storage.local.set({ config: { ...custom, services: ['ignored'] } });
    await saveConfig(custom);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(custom));
    expect(callback).not.toHaveBeenCalledWith(expect.objectContaining({ services: ['ignored'] }));
    unwatch();
  });
});

describe('latch offsets', () => {
  it('stores offsets per service', async () => {
    expect(await getLatchOffset('argocd')).toBeUndefined();
    await setLatchOffset('argocd', 120);
    await setLatchOffset('grafana', -40);
    expect(await getLatchOffset('argocd')).toBe(120);
    expect(await getLatchOffset('grafana')).toBe(-40);
  });

  it('keeps offsets out of the config', async () => {
    await setLatchOffset('argocd', 120);
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
  });
});
