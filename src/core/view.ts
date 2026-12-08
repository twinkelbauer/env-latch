import { NEUTRAL_COLOR, type CollapsedStyle, type Config, type Env, type Stage } from './config';
import { readableTextColor } from './color';
import { renderLabel } from './label';
import type { Match } from './rules';

export interface LatchView {
  label: string;
  color: string;
  textColor: string;
  frame: boolean;
  collapsedStyle: CollapsedStyle;
  /** False when the matched stage is not in the config. */
  knownStage: boolean;
}

export function findStage(config: Config, name: string | undefined): Stage | undefined {
  return name === undefined ? undefined : config.stages.find((s) => s.name === name);
}

export function stageColor(config: Config, name: string | undefined): string {
  return findStage(config, name)?.color ?? NEUTRAL_COLOR;
}

/** True when the match's stage and project are a configured env. */
export function isKnownEnv(config: Config, match: Match): boolean {
  return config.envs.some((e) => e.stage === match.stage && e.project === match.project);
}

/** What the latch and frame show for a matched page. */
export function latchView(config: Config, match: Match): LatchView {
  const stage = findStage(config, match.stage);
  const color = stage?.color ?? NEUTRAL_COLOR;
  return {
    label: renderLabel(config.labelTemplate, match),
    color,
    textColor: readableTextColor(color),
    frame: stage?.frame ?? false,
    collapsedStyle: config.collapsedStyle,
    knownStage: stage !== undefined,
  };
}

/**
 * Adds the current env to a config copy, plus its stage in the neutral
 * colour if the stage is missing. Returns the config unchanged when the match
 * lacks a stage or project.
 */
export function addEnvToConfig(config: Config, match: Match): Config {
  const { stage, project } = match;
  if (stage === undefined || project === undefined) return config;
  const next: Config = { ...config, stages: [...config.stages], envs: [...config.envs] };
  if (!findStage(next, stage)) next.stages.push({ name: stage, color: NEUTRAL_COLOR, frame: false });
  const env: Env = { stage, project };
  if (!isKnownEnv(next, match)) next.envs.push(env);
  return next;
}
