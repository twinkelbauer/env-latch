import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG, NEUTRAL_COLOR, type Config } from './config';
import { buildMenu, matchesFilter } from './menu';
import { matchHost } from './rules';

const config: Config = {
  ...cloneConfig(DEFAULT_CONFIG),
  rules: [{ id: 'default', hostTemplate: '{service}.{stage}.{project}.example.com' }],
  envs: [
    { stage: 'dev', project: 'shop' },
    { stage: 'prod', project: 'shop' },
    { stage: 'dev', project: 'blog' },
  ],
  services: ['argocd', 'grafana'],
};
const url = 'https://argocd.dev.shop.example.com/apps/foo?x=1#h';
const match = matchHost('argocd.dev.shop.example.com', config.rules)!;

describe('buildMenu', () => {
  it('links envs to the current service with the path kept', () => {
    const { envs } = buildMenu(config, match, url);
    expect(envs?.map((e) => [e.label, e.href, e.current, e.color])).toEqual([
      ['dev · shop', 'https://argocd.dev.shop.example.com/apps/foo?x=1#h', true, '#16a34a'],
      ['prod · shop', 'https://argocd.prod.shop.example.com/apps/foo?x=1#h', false, '#dc2626'],
      ['dev · blog', 'https://argocd.dev.blog.example.com/apps/foo?x=1#h', false, '#16a34a'],
    ]);
  });

  it('links services to the current env at /', () => {
    const { services } = buildMenu(config, match, url);
    expect(services?.map((s) => [s.label, s.href, s.current])).toEqual([
      ['argocd', 'https://argocd.dev.shop.example.com/', true],
      ['grafana', 'https://grafana.dev.shop.example.com/', false],
    ]);
  });

  it('offers to add an unknown env', () => {
    expect(buildMenu(config, match, url).addEnv).toBe(false);
    const qa = matchHost('argocd.qa.shop.example.com', config.rules)!;
    expect(buildMenu(config, qa, url).addEnv).toBe(true);
  });

  it('uses the neutral colour for envs with an unknown stage', () => {
    // validate() would reject this, but the menu must not crash on it.
    const c = { ...config, envs: [{ stage: 'qa', project: 'x' }] };
    expect(buildMenu(c, match, url).envs?.[0]?.color).toBe(NEUTRAL_COLOR);
  });

  it('omits the services section when the template has no {service}', () => {
    const c: Config = { ...config, rules: [{ id: 'r', hostTemplate: 'ops.{stage}.{project}.example.com' }] };
    const m = matchHost('ops.dev.shop.example.com', c.rules)!;
    const model = buildMenu(c, m, 'https://ops.dev.shop.example.com/x');
    expect(model.services).toBeUndefined();
    expect(model.envs?.map((e) => e.href)).toContain('https://ops.prod.shop.example.com/x');
  });

  it('omits the envs section when the template has neither {stage} nor {project}', () => {
    const c: Config = {
      ...config,
      rules: [{ id: 'r', hostTemplate: '{service}.ops.example.com', defaults: { stage: 'prod', project: 'ops' } }],
    };
    const m = matchHost('grafana.ops.example.com', c.rules)!;
    const model = buildMenu(c, m, 'https://grafana.ops.example.com/x');
    expect(model.envs).toBeUndefined();
    expect(model.services?.map((s) => s.href)).toEqual(['https://argocd.ops.example.com/', 'https://grafana.ops.example.com/']);
  });

  it('only lists envs reachable through the template', () => {
    const c: Config = { ...config, rules: [{ id: 'r', hostTemplate: '{service}.{stage}.example.com', defaults: { project: 'shop' } }] };
    const m = matchHost('argocd.dev.example.com', c.rules)!;
    expect(buildMenu(c, m, 'https://argocd.dev.example.com/').envs?.map((e) => e.label)).toEqual([
      'dev · shop',
      'prod · shop',
    ]);
  });

  it('keeps the port', () => {
    const m = matchHost('argocd.dev.shop.example.com', config.rules)!;
    const model = buildMenu(config, m, 'http://argocd.dev.shop.example.com:5555/a');
    expect(model.services?.[1]?.href).toBe('http://grafana.dev.shop.example.com:5555/');
  });
});

describe('matchesFilter', () => {
  it('matches case-insensitive substrings and all words', () => {
    expect(matchesFilter('prod · shop', '')).toBe(true);
    expect(matchesFilter('prod · shop', 'PRO')).toBe(true);
    expect(matchesFilter('prod · shop', 'prod sh')).toBe(true);
    expect(matchesFilter('prod · shop', 'prod blog')).toBe(false);
  });
});
