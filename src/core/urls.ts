import type { Part, Rule } from './config';

export type Target = Partial<Record<Part, string>>;

/**
 * Builds the URL of another env or service from the rule that matched the
 * current page. Protocol and port are kept; path, query and hash only when
 * `keepPath` is set, otherwise the target is `/`.
 */
export function buildTargetUrl(
  currentUrl: string,
  rule: Rule,
  target: Target,
  { keepPath }: { keepPath: boolean },
): string {
  const url = new URL(currentUrl);
  const host = rule.hostTemplate.replace(/\{(stage|project|service)\}/g, (_, part: Part) => {
    const value = target[part];
    if (value === undefined || value === '') {
      throw new Error(`buildTargetUrl: no value for {${part}} in ${rule.hostTemplate}`);
    }
    return value;
  });
  const result = new URL(`${url.protocol}//${host}${url.port ? `:${url.port}` : ''}/`);
  if (keepPath) {
    result.pathname = url.pathname;
    result.search = url.search;
    result.hash = url.hash;
  }
  return result.href;
}
