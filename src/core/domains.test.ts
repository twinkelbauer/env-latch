import { describe, expect, it } from 'vitest';
import { extraPatterns, isBuiltIn, matchPatternFor, planRegistration, ruleAccess, scriptId } from './domains';

describe('matchPatternFor', () => {
  it('turns everything up to the last placeholder into a wildcard', () => {
    expect(matchPatternFor('{service}.{stage}.{project}.example.com')).toBe('*://*.example.com/*');
    expect(matchPatternFor('{service}.{stage}.example.com')).toBe('*://*.example.com/*');
    expect(matchPatternFor('{service}.tools.{stage}.example.com')).toBe('*://*.example.com/*');
    expect(matchPatternFor('grafana-{stage}.example.com')).toBe('*://*.example.com/*');
  });

  it('keeps a fixed host as is', () => {
    expect(matchPatternFor('grafana.example.com')).toBe('*://grafana.example.com/*');
    expect(matchPatternFor('Grafana.Example.com.')).toBe('*://grafana.example.com/*');
  });

  it('returns null without a fixed domain or for broken hosts', () => {
    expect(matchPatternFor('{service}.{stage}')).toBeNull();
    expect(matchPatternFor('')).toBeNull();
    expect(matchPatternFor('a..b')).toBeNull();
  });
});

describe('isBuiltIn and ruleAccess', () => {
  const builtIn = ['internal.test'];

  it('recognises the built-in domain and its subdomains', () => {
    expect(isBuiltIn('*://*.internal.test/*', builtIn)).toBe(true);
    expect(isBuiltIn('*://*.shop.internal.test/*', builtIn)).toBe(true);
    expect(isBuiltIn('*://grafana.internal.test/*', builtIn)).toBe(true);
    expect(isBuiltIn('*://*.notinternal.test/*', builtIn)).toBe(false);
    expect(isBuiltIn('*://*.example.com/*', builtIn)).toBe(false);
  });

  it('classifies rules', () => {
    expect(ruleAccess({ hostTemplate: '{service}.{stage}.{project}.internal.test' }, builtIn)).toEqual({ kind: 'built-in' });
    expect(ruleAccess({ hostTemplate: '{service}.{stage}' }, builtIn)).toEqual({ kind: 'no-domain' });
    expect(ruleAccess({ hostTemplate: '{service}.{stage}.example.com' }, builtIn)).toEqual({
      kind: 'extra',
      pattern: '*://*.example.com/*',
    });
  });

  it('lists distinct extra patterns in rule order', () => {
    const rules = [
      { hostTemplate: '{service}.{stage}.{project}.internal.test' },
      { hostTemplate: '{service}.{stage}.b.example' },
      { hostTemplate: '{service}.a.example' },
      { hostTemplate: '{stage}.b.example' },
    ];
    expect(extraPatterns(rules, builtIn)).toEqual(['*://*.b.example/*', '*://*.a.example/*']);
  });
});

describe('planRegistration', () => {
  const a = '*://*.a.example/*';
  const b = '*://*.b.example/*';

  it('registers missing scripts and unregisters stale ones', () => {
    const plan = planRegistration([a, b], [
      { id: scriptId(a), matches: [a] },
      { id: scriptId('*://*.old.example/*'), matches: ['*://*.old.example/*'] },
      { id: 'someone-else', matches: ['*://*/*'] },
    ]);
    expect(plan).toEqual({ unregister: [scriptId('*://*.old.example/*')], register: [{ id: scriptId(b), pattern: b }] });
  });

  it('re-registers a script whose matches changed', () => {
    const plan = planRegistration([a], [{ id: scriptId(a), matches: ['*://x/*'] }]);
    expect(plan).toEqual({ unregister: [scriptId(a)], register: [{ id: scriptId(a), pattern: a }] });
  });

  it('does nothing when in sync', () => {
    expect(planRegistration([a], [{ id: scriptId(a), matches: [a] }])).toEqual({ unregister: [], register: [] });
  });
});
