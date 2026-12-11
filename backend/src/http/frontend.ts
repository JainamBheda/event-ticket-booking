import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import express, { type Request, type Router } from 'express';

const ONE_YEAR_IN_SECONDS = 31_536_000;

function isApiPath(path: string): boolean {
  return path === '/api' || path.startsWith('/api/');
}

/** A browser navigating to a client-side route such as /my-bookings (not a file, not the API). */
function isPageRequest(req: Request): boolean {
  return (req.method === 'GET' || req.method === 'HEAD') && !isApiPath(req.path) && extname(req.path) === '';
}

/**
 * Serves the built single-page app (`vite build` output) next to the API, so one service hosts the whole
 * product. Real files come from `dir`; client-side routes get index.html, so refreshing a page or opening a
 * shared link works. API paths, missing files and other methods fall through to the JSON 404 handler.
 */
export function createFrontendRouter(dir: string): Router {
  const root = resolve(dir);
  const appShell = join(root, 'index.html');
  if (!existsSync(appShell)) {
    throw new Error(`STATIC_DIR "${dir}" has no index.html: build the frontend first (npm run build in frontend/)`);
  }
  const fingerprintedAssets = join(root, 'assets') + sep;

  const router = express.Router();
  router.use(
    express.static(root, {
      setHeaders(res, filePath) {
        // Vite puts a content hash in every asset's file name, so those never change; everything else
        // (index.html, favicon) must be revalidated so a new deploy reaches returning visitors.
        res.setHeader(
          'Cache-Control',
          filePath.startsWith(fingerprintedAssets) ? `public, max-age=${ONE_YEAR_IN_SECONDS}, immutable` : 'no-cache',
        );
      },
    }),
  );
  router.use((req, res, next) => {
    if (!isPageRequest(req)) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(appShell);
  });
  return router;
}
