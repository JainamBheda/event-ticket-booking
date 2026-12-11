import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { createTestContext, TEST_JWT_SECRET } from './helpers/testApp';

const APP_SHELL = '<!doctype html><html><body><div id="root"></div>TicketNest app shell</body></html>';

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ticketnest-frontend-'));
  tempDirs.push(dir);
  return dir;
}

/** A folder shaped like `vite build` output: index.html, fingerprinted assets, public files. */
let builtFrontend: string;

beforeAll(() => {
  builtFrontend = tempDir();
  writeFileSync(join(builtFrontend, 'index.html'), APP_SHELL);
  writeFileSync(join(builtFrontend, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  mkdirSync(join(builtFrontend, 'assets'));
  writeFileSync(join(builtFrontend, 'assets', 'index-1a2b3c.js'), 'console.log("app");');
});

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function appServing(staticDir: string) {
  return createApp({ db: openDatabase(':memory:'), jwtSecret: TEST_JWT_SECRET, bcryptRounds: 4, staticDir });
}

describe('serving the built frontend next to the API (single-service deployment)', () => {
  it('serves the app shell at the site root', async () => {
    const response = await request(appServing(builtFrontend)).get('/');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/html/);
    expect(response.text).toContain('TicketNest app shell');
  });

  it('makes browsers revalidate the app shell, so a new deploy is picked up', async () => {
    const response = await request(appServing(builtFrontend)).get('/');

    expect(response.headers['cache-control']).toMatch(/no-cache/);
  });

  it('serves built files, caching fingerprinted assets for a year', async () => {
    const response = await request(appServing(builtFrontend)).get('/assets/index-1a2b3c.js');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/javascript/);
    expect(response.headers['cache-control']).toMatch(/max-age=31536000/);
    expect(response.headers['cache-control']).toMatch(/immutable/);
  });

  it('serves public files such as the favicon', async () => {
    const response = await request(appServing(builtFrontend)).get('/favicon.svg');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/svg/);
  });

  it.each(['/events', '/my-bookings', '/wallet', '/admin', '/login?next=%2Fwallet'])(
    'answers the client-side route %s with the app shell, so refreshing or sharing a link works',
    async (path) => {
      const response = await request(appServing(builtFrontend)).get(path);

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/text\/html/);
      expect(response.text).toContain('TicketNest app shell');
    },
  );

  it('still serves the API', async () => {
    const response = await request(appServing(builtFrontend)).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('keeps JSON 404 errors for unknown API routes', async () => {
    const response = await request(appServing(builtFrontend)).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('answers a missing file with 404 instead of the app shell', async () => {
    const response = await request(appServing(builtFrontend)).get('/assets/index-old.js');

    expect(response.status).toBe(404);
    expect(response.text).not.toContain('TicketNest app shell');
  });

  it('only falls back to the app shell for page requests, not other methods', async () => {
    const response = await request(appServing(builtFrontend)).post('/events');

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses to start when the folder has no index.html (frontend not built)', () => {
    expect(() => appServing(tempDir())).toThrow(/index\.html/);
  });
});

describe('without a frontend folder (API only, the default)', () => {
  it('answers non-API paths with a JSON 404', async () => {
    const response = await request(createTestContext().app).get('/');

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({ code: 'NOT_FOUND' });
  });
});
