import type { Part, Rule } from './config';
import { PARTS } from './config';

export interface Match {
  rule: Rule;
  stage?: string;
  project?: string;
  service?: string;
}

export interface CompiledRule {
  rule: Rule;
  regex: RegExp;
  parts: Part[];
}

const PLACEHOLDER_RE = /\{(stage|project|service)\}/g;

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Placeholders present in a host template, in order of appearance. */
export function templateParts(template: string): Part[] {
  return [...template.matchAll(PLACEHOLDER_RE)].map((m) => m[1] as Part);
}

/** Turns a host template into an anchored, case-insensitive regex. Each placeholder matches one DNS label. */
export function compileRule(rule: Rule): CompiledRule {
  let source = '';
  let last = 0;
  const parts: Part[] = [];
  for (const m of rule.hostTemplate.matchAll(PLACEHOLDER_RE)) {
    source += escapeRegex(rule.hostTemplate.slice(last, m.index));
    source += `(?<${m[1]}>[^.]+)`;
    parts.push(m[1] as Part);
    last = m.index + m[0].length;
  }
  source += escapeRegex(rule.hostTemplate.slice(last));
  return { rule, regex: new RegExp(`^${source}$`, 'i'), parts };
}

/** Matches a hostname (a port, if present, is ignored) against rules in order; the first match wins. */
export function matchHost(hostname: string, rules: Rule[]): Match | null {
  const host = hostname.replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();
  for (const rule of rules) {
    const { regex } = compileRule(rule);
    const m = regex.exec(host);
    if (!m) continue;
    const match: Match = { rule };
    for (const part of PARTS) {
      const value = m.groups?.[part] ?? rule.defaults?.[part];
      if (value !== undefined) match[part] = value;
    }
    return match;
  }
  return null;
}
