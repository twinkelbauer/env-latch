import type { Config, Env } from './config';
import { templateParts, type Match } from './rules';
import { buildTargetUrl } from './urls';
import { isKnownEnv, stageColor } from './view';

export interface LinkItem {
  kind: 'env' | 'service';
  label: string;
  href: string;
  current: boolean;
  /** Stage colour for the dot (env items only). */
  color?: string;
}

export interface MenuModel {
  /** Undefined when the matched rule cannot switch env (no {stage} or {project} in its template). */
  envs?: LinkItem[];
  /** Undefined when the matched rule has no {service} placeholder. */
  services?: LinkItem[];
  /** Shown when the current stage/project pair is not a configured env. */
  addEnv: boolean;
}

/** Builds the switcher menu entries for the current page. */
export function buildMenu(config: Config, match: Match, currentUrl: string): MenuModel {
  const parts = templateParts(match.rule.hostTemplate);
  const model: MenuModel = {
    addEnv: match.stage !== undefined && match.project !== undefined && !isKnownEnv(config, match),
  };

  if (parts.includes('stage') || parts.includes('project')) {
    // An env whose stage or project is not in the template can only be reached if it equals the current value.
    const reachable = (env: Env) =>
      (parts.includes('stage') || env.stage === match.stage) && (parts.includes('project') || env.project === match.project);
    model.envs = config.envs.filter(reachable).map((env) => ({
      kind: 'env',
      label: `${env.stage} · ${env.project}`,
      href: buildTargetUrl(currentUrl, match.rule, { ...match, ...env }, { keepPath: true }),
      current: env.stage === match.stage && env.project === match.project,
      color: stageColor(config, env.stage),
    }));
  }

  if (parts.includes('service')) {
    model.services = config.services.map((service) => ({
      kind: 'service',
      label: service,
      href: buildTargetUrl(currentUrl, match.rule, { ...match, service }, { keepPath: false }),
      current: service === match.service,
    }));
  }

  return model;
}

/** Case-insensitive substring filter; every word must appear. */
export function matchesFilter(label: string, filter: string): boolean {
  const text = label.toLowerCase();
  return filter
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}
