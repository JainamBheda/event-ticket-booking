import { describe, expect, it } from 'vitest';
import { robotsAllows } from '../../src/importers/robots';

const ROBOTS = `
# Example
User-agent: *
Disallow: /private
Disallow: /*?
Allow: /private/open
Disallow: /*.pdf$

User-agent: Scrapy
User-agent: TicketNestDemoBot
Disallow: /events/secret
`;

const allows = (robots: string, path: string, agent = 'SomeCrawler') =>
  robotsAllows(robots, `https://site.example${path}`, agent);

describe('robotsAllows', () => {
  it('follows the rules for every crawler', () => {
    expect(allows(ROBOTS, '/events/music')).toBe(true);
    expect(allows(ROBOTS, '/private/area')).toBe(false);
    expect(allows(ROBOTS, '/private/open/page')).toBe(true);
    expect(allows(ROBOTS, '/events?page=2')).toBe(false);
    expect(allows(ROBOTS, '/files/a.pdf')).toBe(false);
    expect(allows(ROBOTS, '/files/a.pdf.html')).toBe(true);
  });

  it('uses only the group that names our crawler when there is one', () => {
    expect(allows(ROBOTS, '/events/secret', 'TicketNestDemoBot')).toBe(false);
    expect(allows(ROBOTS, '/private/area', 'TicketNestDemoBot')).toBe(true);
  });

  it('allows everything when there are no rules, or an empty Disallow', () => {
    expect(allows('', '/anything')).toBe(true);
    expect(allows('User-agent: *\nDisallow:', '/anything')).toBe(true);
  });

  it('lets Allow win a tie with Disallow', () => {
    expect(allows('User-agent: *\nDisallow: /a\nAllow: /a', '/a')).toBe(true);
  });
});
