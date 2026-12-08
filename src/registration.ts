import { extraPatterns, planRegistration } from './core/domains';
import { BUILT_IN_DOMAINS } from './extension';
import { loadConfig } from './storage';

// Must match the file WXT emits for entrypoints/latch.content.ts.
const LATCH_SCRIPT = 'content-scripts/latch.js';

/**
 * Registers the latch content script on every rule domain outside the built-in
 * domains (all of them in release builds) whose host permission is granted, and unregisters the rest.
 */
async function reconcileOnce(): Promise<void> {
  const config = await loadConfig();
  const granted: string[] = [];
  for (const pattern of extraPatterns(config.rules, BUILT_IN_DOMAINS)) {
    if (await browser.permissions.contains({ origins: [pattern] })) granted.push(pattern);
  }
  const registered = await browser.scripting.getRegisteredContentScripts();
  const plan = planRegistration(granted, registered);
  if (plan.unregister.length > 0) await browser.scripting.unregisterContentScripts({ ids: plan.unregister });
  if (plan.register.length > 0) {
    await browser.scripting.registerContentScripts(
      plan.register.map(({ id, pattern }) => ({
        id,
        matches: [pattern],
        js: [LATCH_SCRIPT],
        runAt: 'document_start' as const,
        allFrames: false,
      })),
    );
  }
}

let queue: Promise<void> = Promise.resolve();

/** Runs reconciliations one after another, so overlapping triggers cannot race. */
export function reconcileContentScripts(): Promise<void> {
  queue = queue.then(reconcileOnce).catch((error: unknown) => {
    console.error('[Env Latch] could not update content scripts for extra domains:', error);
  });
  return queue;
}
