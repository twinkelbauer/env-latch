// Site access for rules outside the built-in domains (ADR step 8).
import type { Rule } from '../../src/core/config';
import { extraPatterns, ruleAccess } from '../../src/core/domains';
import { BUILT_IN_DOMAINS } from '../../src/extension';
import { button, h } from '../../src/ui/options/dom';

const ALL_HOSTS = ['*://*/*', '<all_urls>'];

export function createAccess(onChange: () => void) {
  // Origins currently granted, kept up to date by refresh() and the permission events.
  let origins = new Set<string>();
  const manifestHosts = new Set(browser.runtime.getManifest().host_permissions ?? []);

  const isGranted = (pattern: string) => origins.has(pattern) || ALL_HOSTS.some((o) => origins.has(o));

  async function refresh() {
    origins = new Set((await browser.permissions.getAll()).origins ?? []);
    onChange();
  }
  browser.permissions.onAdded.addListener(() => void refresh());
  browser.permissions.onRemoved.addListener(() => void refresh());

  /**
   * Asks for site access to `patterns`. Must be called synchronously from a click
   * handler (before any await), or Firefox refuses to show the prompt.
   */
  function request(patterns: string[]): Promise<boolean> {
    if (patterns.length === 0) return Promise.resolve(true);
    return browser.permissions.request({ origins: patterns }).catch((error: unknown) => {
      console.warn('[Env Latch] permission request failed:', error);
      return false;
    });
  }

  return {
    refresh,
    request,

    /** Extra-domain patterns the rules need that are not granted yet. */
    missing(rules: readonly Rule[]): string[] {
      return extraPatterns(rules, BUILT_IN_DOMAINS).filter((p) => !isGranted(p));
    },

    /** Note shown under a rule in the rules editor. */
    note(hostTemplate: string): { text: string; inactive: boolean } | undefined {
      if (hostTemplate.trim() === '') return undefined;
      const access = ruleAccess({ hostTemplate }, BUILT_IN_DOMAINS);
      if (access.kind === 'built-in') return undefined;
      if (access.kind === 'no-domain') {
        return { text: 'Inactive: the template has no fixed domain, so site access cannot be granted for it.', inactive: true };
      }
      if (isGranted(access.pattern)) return { text: `Site access granted for ${access.pattern}`, inactive: false };
      return { text: `Inactive: needs site access for ${access.pattern}. Grant it under Site access.`, inactive: true };
    },

    /** The Site access section for the saved rules. Lives outside the locked form, so its buttons always work. */
    section(rules: readonly Rule[]): HTMLElement {
      const needed = extraPatterns(rules, BUILT_IN_DOMAINS);
      const rows = needed.map((pattern) =>
        h(
          'div',
          { className: 'row' },
          h('code', { className: 'mono grow' }, pattern),
          isGranted(pattern)
            ? h('span', { className: 'badge ok' }, 'Granted')
            : h('span', { className: 'badge warn' }, 'Inactive'),
          !isGranted(pattern) && button('Grant access', () => void request([pattern]), { className: 'primary' }),
        ),
      );
      // Granted earlier for a rule that has since been removed or changed.
      const unused = [...origins].filter((o) => !manifestHosts.has(o) && !needed.includes(o));
      const unusedRows = unused.map((origin) =>
        h(
          'div',
          { className: 'row' },
          h('code', { className: 'mono grow' }, origin),
          h('span', { className: 'badge' }, 'Not used by any rule'),
          button('Remove access', () => void browser.permissions.remove({ origins: [origin] })),
        ),
      );
      const builtIn =
        BUILT_IN_DOMAINS.length > 0 ? `The extension always runs on ${BUILT_IN_DOMAINS.join(', ')}. Rules for other domains` : 'Each rule';
      return h(
        'section',
        {},
        h('h2', {}, 'Site access'),
        h('p', { className: 'hint' }, `${builtIn} needs access to its domain; without it the rule is inactive.`),
        ...rows,
        ...unusedRows,
        rows.length === 0 && unusedRows.length === 0
          ? h('p', { className: 'muted' }, rules.length === 0 ? 'No rules yet. Add one under URL rules.' : 'All saved rules are on built-in domains. No extra access is needed.')
          : null,
      );
    },
  };
}
