import { storage } from 'wxt/utils/storage';
import { cloneConfig, DEFAULT_CONFIG, migrate, validate, type Config } from './core/config';

// The config lives in storage.local, or in storage.sync when the user turns sync on.
const LOCAL_CONFIG_KEY = 'local:config';
const SYNC_CONFIG_KEY = 'sync:config';
// Device-specific state lives in storage.local outside Config, so it is never exported or synced.
const USE_SYNC_KEY = 'local:useSync';
const LATCH_OFFSETS_KEY = 'local:latchOffsets';

type ConfigKey = typeof LOCAL_CONFIG_KEY | typeof SYNC_CONFIG_KEY;

function parseStored(value: unknown): Config {
  if (value === null || value === undefined) return cloneConfig(DEFAULT_CONFIG);
  try {
    return migrate(value);
  } catch (error) {
    console.warn('[Env Latch] stored config is invalid, using defaults:', error);
    return cloneConfig(DEFAULT_CONFIG);
  }
}

/** True when the config is kept in storage.sync. */
export async function getUseSync(): Promise<boolean> {
  return (await storage.getItem<boolean>(USE_SYNC_KEY)) === true;
}

async function configKey(): Promise<ConfigKey> {
  return (await getUseSync()) ? SYNC_CONFIG_KEY : LOCAL_CONFIG_KEY;
}

/** Loads the config. Returns the defaults when nothing is stored or the stored data is invalid. */
export async function loadConfig(): Promise<Config> {
  return parseStored(await storage.getItem<unknown>(await configKey()));
}

/** Validates and saves the config. Throws a ConfigError and stores nothing when it is invalid. */
export async function saveConfig(config: Config): Promise<void> {
  const valid = validate(config);
  await storage.setItem(await configKey(), valid);
}

/**
 * Calls `callback` with the new config whenever it changes, including when the
 * sync toggle switches to a different config. Returns a function that stops watching.
 */
export function watchConfig(callback: (config: Config) => void): () => void {
  // Both areas are watched from the start, so no change is missed while the flag is read.
  const onArea = (key: ConfigKey) => async (value: unknown) => {
    if ((await configKey()) === key) callback(parseStored(value));
  };
  const unwatchers = [
    storage.watch<unknown>(LOCAL_CONFIG_KEY, onArea(LOCAL_CONFIG_KEY)),
    storage.watch<unknown>(SYNC_CONFIG_KEY, onArea(SYNC_CONFIG_KEY)),
    storage.watch<boolean>(USE_SYNC_KEY, async () => callback(await loadConfig())),
  ];
  return () => unwatchers.forEach((unwatch) => unwatch());
}

/**
 * The config stored in storage.sync, or null when there is none or it is invalid.
 * Used to ask the user which config to keep before turning sync on.
 */
export async function getSyncedConfig(): Promise<Config | null> {
  const value = await storage.getItem<unknown>(SYNC_CONFIG_KEY);
  if (value === null || value === undefined) return null;
  try {
    return migrate(value);
  } catch {
    return null;
  }
}

/**
 * Turns sync on or off without losing the config.
 *
 * - On, `keep: 'local'` (default): this device's config is copied to storage.sync.
 * - On, `keep: 'sync'`: the config already in storage.sync is used (this device's
 *   is copied instead when sync holds none or an invalid one).
 * - Off: the synced config is copied back to storage.local.
 *
 * The data is written before the flag flips, so watchers always see a complete config.
 */
export async function setUseSync(on: boolean, { keep = 'local' }: { keep?: 'local' | 'sync' } = {}): Promise<void> {
  if (on === (await getUseSync())) return;
  if (on) {
    const synced = keep === 'sync' ? await getSyncedConfig() : null;
    if (!synced) {
      const local = parseStored(await storage.getItem<unknown>(LOCAL_CONFIG_KEY));
      await storage.setItem(SYNC_CONFIG_KEY, local);
    }
  } else {
    const synced = parseStored(await storage.getItem<unknown>(SYNC_CONFIG_KEY));
    await storage.setItem(LOCAL_CONFIG_KEY, synced);
  }
  await storage.setItem(USE_SYNC_KEY, on);
}

export async function getLatchOffset(key: string): Promise<number | undefined> {
  const offsets = await storage.getItem<Record<string, number>>(LATCH_OFFSETS_KEY);
  return offsets?.[key];
}

export async function setLatchOffset(key: string, x: number): Promise<void> {
  const offsets = (await storage.getItem<Record<string, number>>(LATCH_OFFSETS_KEY)) ?? {};
  await storage.setItem(LATCH_OFFSETS_KEY, { ...offsets, [key]: x });
}
