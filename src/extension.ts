// Constants and message types shared by the background, content script and options page.

/**
 * Domains granted in the manifest and covered by the static content script.
 * Release builds have none; every domain comes from a rule and is granted at runtime.
 * `localhost` (the test fixture) exists only in dev builds; keep in sync with `wxt.config.ts`.
 */
export const BUILT_IN_DOMAINS: readonly string[] = import.meta.env.DEV ? ['localhost'] : [];

/** Keyboard commands, as named in the manifest's `commands`. */
export type CommandName = 'open-switcher' | 'toggle-latch';

export type Message =
  /** Content script -> background: content scripts cannot open the options page themselves. */
  | { type: 'open-options' }
  /** Background -> content script: a keyboard command was pressed in this tab. */
  | { type: 'command'; command: CommandName };

export function isMessage(value: unknown): value is Message {
  return typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
}
