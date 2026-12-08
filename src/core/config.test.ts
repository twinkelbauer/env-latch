import { describe, expect, it } from 'vitest';
import { cloneConfig, ConfigError, DEFAULT_CONFIG, migrate, validate, type Config } from './config';

function withChanges(change: (c: Record<string, any>) => void): unknown {
  const c = cloneConfig(DEFAULT_CONFIG) as unknown as Record<string, any>;
  c.rules = [{ id: 'default', hostTemplate: '{service}.{stage}.{project}.example.com' }];
  change(c);
  return c;
}

describe('DEFAULT_CONFIG', () => {
  it('is valid', () => {
    expect(validate(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG);
  });

  it('ships without rules, so no domain is built in', () => {
    expect(DEFAULT_CONFIG.rules).toEqual([]);
  });

  it('only frames prod', () => {
    expect(DEFAULT_CONFIG.stages.filter((s) => s.frame).map((s) => s.name)).toEqual(['prod']);
  });
});

describe('validate', () => {
  it('accepts a full config', () => {
    const c: Config = {
      ...cloneConfig(DEFAULT_CONFIG),
      envs: [
        { stage: 'dev', project: 'shop' },
        { stage: 'prod', project: 'shop' },
      ],
      services: ['argocd', 'grafana'],
      labelTemplate: '{project}/{stage}',
      collapsedStyle: 'strip',
    };
    expect(validate(c)).toEqual(c);
  });

  it.each<[string, (c: Record<string, any>) => void, RegExp]>([
    ['non-object', () => {}, /./],
    ['wrong version', (c) => (c.version = 2), /^version:/],
    ['rules not a list', (c) => (c.rules = {}), /^rules: expected a list/],
    ['rule without template', (c) => (c.rules[0].hostTemplate = ''), /rules\[0\]\.hostTemplate: must not be empty/],
    ['rule with scheme', (c) => (c.rules[0].hostTemplate = 'https://{service}.x.com'), /host name only/],
    ['rule with unknown placeholder', (c) => (c.rules[0].hostTemplate = '{region}.x.com'), /unknown placeholder \{region\}/],
    ['duplicate rule id', (c) => c.rules.push({ ...c.rules[0] }), /rules\[1\]\.id: duplicate "default"/],
    ['stage name a number', (c) => (c.stages[0].name = 3), /stages\[0\]\.name: expected a string, got number 3/],
    ['bad colour', (c) => (c.stages[0].color = 'green'), /stages\[0\]\.color/],
    ['frame not boolean', (c) => (c.stages[0].frame = 'yes'), /stages\[0\]\.frame/],
    ['duplicate stage names', (c) => (c.stages[2].name = 'dev'), /stages\[2\]\.name: duplicate "dev"/],
    ['env with missing stage', (c) => c.envs.push({ stage: 'qa', project: 'x' }), /envs\[0\]\.stage: stage "qa" is not defined/],
    ['duplicate env', (c) => c.envs.push({ stage: 'dev', project: 'x' }, { stage: 'dev', project: 'x' }), /envs\[1\]: duplicate/],
    ['service not a string', (c) => c.services.push(null), /services\[0\]/],
    ['duplicate service', (c) => c.services.push('a', 'a'), /services\[1\]: duplicate "a"/],
    ['bad collapsed style', (c) => (c.collapsedStyle = 'tiny'), /collapsedStyle/],
    ['label template missing', (c) => delete c.labelTemplate, /labelTemplate/],
  ])('rejects %s', (_, change, message) => {
    const input = _ === 'non-object' ? 'nope' : withChanges(change);
    expect(() => validate(input)).toThrow(ConfigError);
    expect(() => validate(input)).toThrow(message);
  });

  it('normalises colours and host templates to lower case', () => {
    const c = validate(withChanges((c) => {
      c.stages[0].color = '#ABCDEF';
      c.rules[0].hostTemplate = '{service}.{stage}.{project}.Example.com';
    }));
    expect(c.stages[0]!.color).toBe('#abcdef');
    expect(c.rules[0]!.hostTemplate).toBe('{service}.{stage}.{project}.example.com');
  });
});

describe('migrate', () => {
  it('fills missing fields from defaults', () => {
    expect(migrate({ services: ['argocd'] })).toEqual({ ...DEFAULT_CONFIG, services: ['argocd'] });
  });

  it('returns the defaults for an empty object', () => {
    expect(migrate({})).toEqual(DEFAULT_CONFIG);
  });

  it('rejects an unsupported version', () => {
    expect(() => migrate({ version: 7 })).toThrow(/unsupported version/);
  });

  it('rejects invalid data', () => {
    expect(() => migrate({ stages: 'x' })).toThrow(ConfigError);
  });
});
