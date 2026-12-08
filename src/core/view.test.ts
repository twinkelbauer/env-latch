import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG, NEUTRAL_COLOR, validate } from './config';
import { matchHost } from './rules';
import { addEnvToConfig, isKnownEnv, latchView } from './view';

const config = { ...cloneConfig(DEFAULT_CONFIG), rules: [{ id: 'default', hostTemplate: '{service}.{stage}.{project}.example.com' }], envs: [{ stage: 'dev', project: 'shop' }] };
const at = (host: string) => matchHost(host, config.rules)!;

describe('latchView', () => {
  it('uses the stage colour and frame flag', () => {
    expect(latchView(config, at('argocd.prod.shop.example.com'))).toMatchObject({
      label: 'prod',
      color: '#dc2626',
      textColor: '#ffffff',
      frame: true,
      knownStage: true,
    });
    expect(latchView(config, at('argocd.dev.shop.example.com')).frame).toBe(false);
  });

  it('is neutral grey without a frame for an unknown stage', () => {
    expect(latchView(config, at('argocd.qa.shop.example.com'))).toMatchObject({
      label: 'qa',
      color: NEUTRAL_COLOR,
      frame: false,
      knownStage: false,
    });
  });
});

describe('addEnvToConfig', () => {
  it('adds an unknown env and its missing stage', () => {
    const m = at('argocd.qa.blog.example.com');
    expect(isKnownEnv(config, m)).toBe(false);
    const next = validate(addEnvToConfig(config, m));
    expect(next.envs).toContainEqual({ stage: 'qa', project: 'blog' });
    expect(next.stages).toContainEqual({ name: 'qa', color: NEUTRAL_COLOR, frame: false });
    expect(isKnownEnv(next, m)).toBe(true);
    expect(config.envs).toHaveLength(1); // input untouched
  });

  it('adds only the env when the stage exists', () => {
    const next = addEnvToConfig(config, at('argocd.prod.blog.example.com'));
    expect(next.stages).toEqual(config.stages);
    expect(next.envs).toContainEqual({ stage: 'prod', project: 'blog' });
  });
});
