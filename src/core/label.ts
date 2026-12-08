import type { Part } from './config';

/** Replaces {stage}, {project} and {service}. Unknown placeholders and missing parts stay as literal text. */
export function renderLabel(template: string, match: Partial<Record<Part, string>>): string {
  return template.replace(/\{(stage|project|service)\}/g, (whole, part: Part) => match[part] ?? whole);
}
