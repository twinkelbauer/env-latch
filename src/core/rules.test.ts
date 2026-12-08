import { describe, expect, it } from 'vitest';
import type { Rule } from './config';
import { compileRule, matchHost, templateParts } from './rules';

const defaultRules: Rule[] = [{ id: 'default', hostTemplate: '{service}.{stage}.{project}.example.com' }];
const defaultRule = defaultRules[0]!;

describe('matchHost', () => {
  it('splits an example.com host into its parts', () => {
    const m = matchHost('argocd.dev.shop.example.com', defaultRules);
    expect(m).toMatchObject({ service: 'argocd', stage: 'dev', project: 'shop' });
    expect(m?.rule.id).toBe('default');
  });

  it('is case-insensitive and ignores a trailing dot', () => {
    expect(matchHost('ArgoCD.Dev.Shop.Example.com.', defaultRules)).toMatchObject({ service: 'argocd', stage: 'dev' });
  });

  it.each([
    ['example.com'],
    ['dev.shop.example.com'], // too few labels
    ['a.argocd.dev.shop.example.com'], // too many labels
    ['argocd.dev.shop.example.com.evil.com'],
    ['argocd.dev.shop.examplexcom'],
    [''],
  ])('returns null for %j', (host) => {
    expect(matchHost(host, defaultRules)).toBeNull();
  });

  it('tries rules in order and the first match wins', () => {
    const rules: Rule[] = [
      { id: 'fixed', hostTemplate: 'grafana.prod.shop.example.com', defaults: { service: 'grafana', stage: 'prod', project: 'shop' } },
      ...defaultRules,
    ];
    expect(matchHost('grafana.prod.shop.example.com', rules)?.rule.id).toBe('fixed');
    expect(matchHost('argocd.prod.shop.example.com', rules)?.rule.id).toBe('default');
    expect(matchHost('grafana.prod.shop.example.com', [...defaultRules, rules[0]!])?.rule.id).toBe('default');
  });

  it('fills missing parts from rule defaults; captured parts take precedence', () => {
    const rules: Rule[] = [
      { id: 'ops', hostTemplate: '{service}.ops.example.com', defaults: { stage: 'prod', project: 'ops', service: 'x' } },
    ];
    expect(matchHost('grafana.ops.example.com', rules)).toMatchObject({ service: 'grafana', stage: 'prod', project: 'ops' });
  });

  it('leaves parts undefined when neither template nor defaults provide them', () => {
    const m = matchHost('grafana.example.com', [{ id: 'r', hostTemplate: '{service}.example.com' }]);
    expect(m).not.toBeNull();
    expect(m?.stage).toBeUndefined();
    expect(m?.project).toBeUndefined();
  });

  it('ignores the port', () => {
    expect(matchHost('argocd.dev.shop.example.com:8443', defaultRules)).toMatchObject({ service: 'argocd' });
  });
});

describe('compileRule', () => {
  it('treats regex metacharacters in the template literally', () => {
    const rule: Rule = { id: 'r', hostTemplate: '{service}.a+b(c)[d]*$.example.com' };
    const { regex } = compileRule(rule);
    expect(regex.test('x.a+b(c)[d]*$.example.com')).toBe(true);
    expect(regex.test('x.aab(c)[d]*$.example.com')).toBe(false);
    expect(regex.test('x.a+bc[d]*$.example.com')).toBe(false);
  });

  it('treats dots literally', () => {
    expect(matchHost('argocd.dev.shop.examplexcom', defaultRules)).toBeNull();
    expect(matchHost('argocd.dev.shop-example.com', defaultRules)).toBeNull();
  });

  it('reports the parts in template order', () => {
    expect(compileRule(defaultRule).parts).toEqual(['service', 'stage', 'project']);
    expect(templateParts('{stage}-{service}.x.com')).toEqual(['stage', 'service']);
  });
});
