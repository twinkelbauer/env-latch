// Host permissions and dynamic content scripts for rules outside the built-in
// domains. Pure logic: no browser APIs, no wxt imports.

import type { Rule } from './config';

/**
 * The match pattern that covers every host a template can match, or null when
 * the template has no fixed domain (e.g. `{service}.{stage}`).
 *
 * Match patterns allow `*` only as the leftmost label, so everything up to and
 * including the last label with a placeholder becomes `*`:
 * `{service}.{stage}.example.com` -> `*://*.example.com/*`.
 */
export function matchPatternFor(hostTemplate: string): string | null {
  const labels = hostTemplate.trim().toLowerCase().replace(/\.$/, '').split('.');
  if (labels.some((l) => l === '')) return null;
  let last = -1;
  labels.forEach((label, i) => {
    if (/[{}]/.test(label)) last = i;
  });
  if (last === -1) return `*://${labels.join('.')}/*`;
  const suffix = labels.slice(last + 1);
  if (suffix.length === 0) return null;
  return `*://*.${suffix.join('.')}/*`;
}

/** Host part of a pattern from `matchPatternFor`, e.g. `*.example.com`. */
function patternHost(pattern: string): string {
  return pattern.replace(/^\*:\/\//, '').replace(/\/\*$/, '');
}

/**
 * True when the pattern lies inside one of the built-in domains (e.g. `localhost` in dev builds),
 * which the manifest already grants and the static content script already covers.
 */
export function isBuiltIn(pattern: string, builtInDomains: readonly string[]): boolean {
  const host = patternHost(pattern).replace(/^\*\./, '');
  return builtInDomains.some((d) => host === d || host.endsWith(`.${d}`));
}

export type RuleAccess =
  | { kind: 'built-in' }
  | { kind: 'no-domain' }
  | { kind: 'extra'; pattern: string };

/** How a rule's hosts get the content script. */
export function ruleAccess(rule: Pick<Rule, 'hostTemplate'>, builtInDomains: readonly string[]): RuleAccess {
  const pattern = matchPatternFor(rule.hostTemplate);
  if (pattern === null) return { kind: 'no-domain' };
  if (isBuiltIn(pattern, builtInDomains)) return { kind: 'built-in' };
  return { kind: 'extra', pattern };
}

/** Distinct patterns, in rule order, that need an optional host permission. */
export function extraPatterns(rules: readonly Pick<Rule, 'hostTemplate'>[], builtInDomains: readonly string[]): string[] {
  const patterns: string[] = [];
  for (const rule of rules) {
    const access = ruleAccess(rule, builtInDomains);
    if (access.kind === 'extra' && !patterns.includes(access.pattern)) patterns.push(access.pattern);
  }
  return patterns;
}

/** Prefix of the ids of content scripts registered for extra domains. */
export const SCRIPT_ID_PREFIX = 'env-latch-extra:';

export function scriptId(pattern: string): string {
  return `${SCRIPT_ID_PREFIX}${patternHost(pattern)}`;
}

export interface RegistrationPlan {
  unregister: string[];
  register: { id: string; pattern: string }[];
}

/**
 * Compares the scripts that should be registered (one per granted pattern) with
 * the ones that are, and says what to change. Scripts not created by us are ignored.
 */
export function planRegistration(
  granted: readonly string[],
  registered: readonly { id: string; matches?: string[] }[],
): RegistrationPlan {
  const wanted = new Map(granted.map((p) => [scriptId(p), p]));
  const ours = registered.filter((s) => s.id.startsWith(SCRIPT_ID_PREFIX));
  const unregister: string[] = [];
  const kept = new Set<string>();
  for (const script of ours) {
    const pattern = wanted.get(script.id);
    if (pattern !== undefined && script.matches?.length === 1 && script.matches[0] === pattern) kept.add(script.id);
    else unregister.push(script.id);
  }
  const register = [...wanted].filter(([id]) => !kept.has(id)).map(([id, pattern]) => ({ id, pattern }));
  return { unregister, register };
}
