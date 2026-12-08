import { describe, expect, it } from 'vitest';
import type { Rule } from './config';
import { buildTargetUrl } from './urls';

const rule: Rule = { id: 'default', hostTemplate: '{service}.{stage}.{project}.example.com' };
const current = 'https://argocd.dev.shop.example.com/apps/foo?x=1#tab';

describe('buildTargetUrl', () => {
  it('env switch keeps path, query and hash', () => {
    expect(
      buildTargetUrl(current, rule, { service: 'argocd', stage: 'prod', project: 'shop' }, { keepPath: true }),
    ).toBe('https://argocd.prod.shop.example.com/apps/foo?x=1#tab');
  });

  it('service switch resets to /', () => {
    expect(
      buildTargetUrl(current, rule, { service: 'grafana', stage: 'dev', project: 'shop' }, { keepPath: false }),
    ).toBe('https://grafana.dev.shop.example.com/');
  });

  it('keeps protocol and port', () => {
    const url = 'http://argocd.dev.shop.example.com:5555/apps/foo?x=1';
    expect(buildTargetUrl(url, rule, { service: 'argocd', stage: 'test', project: 'shop' }, { keepPath: true })).toBe(
      'http://argocd.test.shop.example.com:5555/apps/foo?x=1',
    );
    expect(buildTargetUrl(url, rule, { service: 'grafana', stage: 'dev', project: 'shop' }, { keepPath: false })).toBe(
      'http://grafana.dev.shop.example.com:5555/',
    );
  });

  it('throws when a placeholder has no value', () => {
    expect(() => buildTargetUrl(current, rule, { service: 'argocd', stage: 'dev' }, { keepPath: true })).toThrow(/project/);
  });
});
