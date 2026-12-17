/**
 * A small robots.txt reader (RFC 9309), so the importer only fetches pages a site allows crawlers to.
 * Rules come from the group naming our crawler, else from the "*" group; the longest matching rule
 * wins and Allow wins a tie. Patterns support "*" (any characters) and "$" (end of the path).
 */

interface Rule {
  allow: boolean;
  pattern: string;
}

interface Group {
  agents: string[];
  rules: Rule[];
}

function parseGroups(robotsTxt: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    const separator = line.indexOf(':');
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (key === 'user-agent') {
      // Consecutive user-agent lines share one group of rules.
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      // An empty Disallow allows everything, so it adds no rule.
      if (current && value !== '') current.rules.push({ allow: key === 'allow', pattern: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function toRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`);
}

/** Whether `url` may be fetched by a crawler whose product token is `agentToken` (e.g. "TicketNestDemoBot"). */
export function robotsAllows(robotsTxt: string, url: string, agentToken: string): boolean {
  const groups = parseGroups(robotsTxt);
  const token = agentToken.toLowerCase();
  const own = groups.filter((group) => group.agents.some((agent) => agent !== '*' && token.includes(agent)));
  const applicable = own.length > 0 ? own : groups.filter((group) => group.agents.includes('*'));

  const { pathname, search } = new URL(url);
  const path = `${pathname}${search}`;
  let best: Rule | null = null;
  for (const rule of applicable.flatMap((group) => group.rules)) {
    if (!toRegExp(rule.pattern).test(path)) continue;
    const longer = !best || rule.pattern.length > best.pattern.length;
    const allowWinsTie = best && rule.pattern.length === best.pattern.length && rule.allow;
    if (longer || allowWinsTie) best = rule;
  }
  return best ? best.allow : true;
}
