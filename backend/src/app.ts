import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import franchiseRouter from './modules/franchises/franchise.routes.js';
import { AppError } from './utils/AppError.js';
import characterRouter from './modules/characters/character.route.js';
import ArcRouter from './modules/arcs/arc.route.js';
import productLineRouter from './modules/product-lines/product-line.route.js';
import figureRouter from './modules/figures/figure.route.js';
import figurePhotoRouter from './modules/figure-photos/figure-photos.route.js';
import accessoryRouter from './modules/accessories/accessory.route.js';
import accessoryPhotoRouter from './modules/accessory-photos/accessory-photos.route.js';
import { serveStatic } from '@hono/node-server/serve-static';
import { UPLOADS_DIR, UPLOADS_ROUTE } from './utils/storage.js';

const app = new Hono();

app.get('/health', (c) => {
  return c.json({ status: 'ok' });
});

app.route("/api/franchises", franchiseRouter);
app.route("/api/characters", characterRouter);
app.route("/api/arcs", ArcRouter)
app.route("/api/product-lines", productLineRouter);
app.route("/api/figures", figureRouter)
app.route("/api", figurePhotoRouter); // /api/figures/:figureId/photos + /api/figure-photos/:photoId
app.route("/api/accessories", accessoryRouter);
app.route("/api", accessoryPhotoRouter); // /api/accessories/:accessoryId/photos + /api/accessory-photos/:photoId

// Photo files: GET /uploads/figures/1/luffy1.webp → <UPLOADS_DIR>/figures/1/luffy1.webp
// root is ONLY the uploads folder, so nothing else of the backend can be downloaded
app.use(`${UPLOADS_ROUTE}/*`, serveStatic({
  root: UPLOADS_DIR,
  rewriteRequestPath: (path) => path.slice(UPLOADS_ROUTE.length),
}));

// non-existent routes handler (404)
app.notFound((c) => {
  return c.json({ ok: false, error: 'Not Found' }, 404);
});

// Global Error handler
app.onError((err, c) => {
  if (err instanceof AppError) {
    return c.json(
      { ok: false, error: err.message },
      err.statusCode as ContentfulStatusCode
    );
  }

  // Unknown Errors (bugs, Network fail/BD)
  console.error('Unexpected error:', err);
  return c.json({ ok: false, error: 'Internal Server Error' }, 500);
});


export default app;
