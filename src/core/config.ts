// Config model and validation. Pure logic: no browser APIs, no wxt imports.

export type Part = 'stage' | 'project' | 'service';
export const PARTS: readonly Part[] = ['stage', 'project', 'service'];

export interface Rule {
  id: string;
  hostTemplate: string;
  defaults?: Partial<Record<Part, string>>;
}

export interface Stage {
  name: string;
  color: string;
  frame: boolean;
}

export interface Env {
  stage: string;
  project: string;
}

export type CollapsedStyle = 'label' | 'strip';

export interface Config {
  version: 1;
  rules: Rule[];
  stages: Stage[];
  envs: Env[];
  services: string[];
  labelTemplate: string;
  collapsedStyle: CollapsedStyle;
}

/** Colour for stages that are not in the config. */
export const NEUTRAL_COLOR = '#6b7280';

export const DEFAULT_CONFIG: Config = {
  version: 1,
  rules: [],
  stages: [
    { name: 'dev', color: '#16a34a', frame: false },
    { name: 'test', color: '#f59e0b', frame: false },
    { name: 'prod', color: '#dc2626', frame: true },
  ],
  envs: [],
  services: [],
  labelTemplate: '{stage}',
  collapsedStyle: 'label',
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function cloneConfig(config: Config): Config {
  return JSON.parse(JSON.stringify(config)) as Config;
}

const COLOR_RE = /^#[0-9a-f]{6}$/i;
const PLACEHOLDER_RE = /\{([^{}]*)\}/g;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new ConfigError(`${path}: ${message}`);
}

function str(value: unknown, path: string, { allowEmpty = false } = {}): string {
  if (typeof value !== 'string') fail(path, `expected a string, got ${describe(value)}`);
  if (!allowEmpty && value.trim() === '') fail(path, 'must not be empty');
  return value;
}

function arr(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) fail(path, `expected a list, got ${describe(value)}`);
  return value;
}

function obj(value: unknown, path: string): Record<string, unknown> {
  if (!isObject(value)) fail(path, `expected an object, got ${describe(value)}`);
  return value;
}

function describe(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'a list';
  return typeof value === 'object' ? 'an object' : `${typeof value} ${JSON.stringify(value)}`;
}

function validateRule(value: unknown, path: string): Rule {
  const o = obj(value, path);
  const id = str(o.id, `${path}.id`);
  const hostTemplate = str(o.hostTemplate, `${path}.hostTemplate`).trim().toLowerCase();
  if (/[/:\s]/.test(hostTemplate)) {
    fail(`${path}.hostTemplate`, 'must be a host name only (no scheme, port, path or spaces)');
  }
  const seen = new Set<string>();
  for (const [, name = ''] of hostTemplate.matchAll(PLACEHOLDER_RE)) {
    if (!(PARTS as readonly string[]).includes(name)) {
      fail(`${path}.hostTemplate`, `unknown placeholder {${name}}; use {stage}, {project} or {service}`);
    }
    if (seen.has(name)) fail(`${path}.hostTemplate`, `placeholder {${name}} appears twice`);
    seen.add(name);
  }
  const rule: Rule = { id, hostTemplate };
  if (o.defaults !== undefined) {
    const d = obj(o.defaults, `${path}.defaults`);
    const defaults: Partial<Record<Part, string>> = {};
    for (const [key, v] of Object.entries(d)) {
      if (!(PARTS as readonly string[]).includes(key)) {
        fail(`${path}.defaults.${key}`, 'unknown part; use stage, project or service');
      }
      if (v === undefined || v === '') continue;
      defaults[key as Part] = str(v, `${path}.defaults.${key}`).trim();
    }
    if (Object.keys(defaults).length > 0) rule.defaults = defaults;
  }
  return rule;
}

/** Checks an unknown value and returns it as a Config, or throws a ConfigError with a readable message. */
export function validate(value: unknown): Config {
  const o = obj(value, 'config');
  if (o.version !== 1) fail('version', `expected 1, got ${describe(o.version)}`);

  const rules = arr(o.rules, 'rules').map((r, i) => validateRule(r, `rules[${i}]`));
  const ruleIds = new Set<string>();
  rules.forEach((r, i) => {
    if (ruleIds.has(r.id)) fail(`rules[${i}].id`, `duplicate "${r.id}"`);
    ruleIds.add(r.id);
  });

  const stages = arr(o.stages, 'stages').map((s, i): Stage => {
    const so = obj(s, `stages[${i}]`);
    const name = str(so.name, `stages[${i}].name`).trim();
    const color = str(so.color, `stages[${i}].color`);
    if (!COLOR_RE.test(color)) fail(`stages[${i}].color`, `expected a colour like #1a2b3c, got "${color}"`);
    if (typeof so.frame !== 'boolean') fail(`stages[${i}].frame`, `expected true or false, got ${describe(so.frame)}`);
    return { name, color: color.toLowerCase(), frame: so.frame };
  });
  const stageNames = new Set<string>();
  stages.forEach((s, i) => {
    if (stageNames.has(s.name)) fail(`stages[${i}].name`, `duplicate "${s.name}"`);
    stageNames.add(s.name);
  });

  const envs = arr(o.envs, 'envs').map((e, i): Env => {
    const eo = obj(e, `envs[${i}]`);
    const stage = str(eo.stage, `envs[${i}].stage`).trim();
    const project = str(eo.project, `envs[${i}].project`).trim();
    if (!stageNames.has(stage)) fail(`envs[${i}].stage`, `stage "${stage}" is not defined in stages`);
    return { stage, project };
  });
  const envKeys = new Set<string>();
  envs.forEach((e, i) => {
    const key = `${e.stage}\u0000${e.project}`;
    if (envKeys.has(key)) fail(`envs[${i}]`, `duplicate env ${e.stage} / ${e.project}`);
    envKeys.add(key);
  });

  const services = arr(o.services, 'services').map((s, i) => str(s, `services[${i}]`).trim());
  const serviceSet = new Set<string>();
  services.forEach((s, i) => {
    if (serviceSet.has(s)) fail(`services[${i}]`, `duplicate "${s}"`);
    serviceSet.add(s);
  });

  const labelTemplate = str(o.labelTemplate, 'labelTemplate');
  if (o.collapsedStyle !== 'label' && o.collapsedStyle !== 'strip') {
    fail('collapsedStyle', `expected "label" or "strip", got ${describe(o.collapsedStyle)}`);
  }

  return { version: 1, rules, stages, envs, services, labelTemplate, collapsedStyle: o.collapsedStyle };
}

/**
 * Brings stored or imported data up to the current version: missing top-level
 * fields are taken from the defaults, then the result is validated.
 */
export function migrate(value: unknown): Config {
  const o = obj(value, 'config');
  const version = o.version ?? 1;
  if (version !== 1) fail('version', `unsupported version ${describe(version)}`);
  const merged: Record<string, unknown> = { ...cloneConfig(DEFAULT_CONFIG), ...o, version: 1 };
  return validate(merged);
}
