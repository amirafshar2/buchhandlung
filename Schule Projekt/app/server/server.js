// Einstiegspunkt: node server/server.js  (Port aus PORT, Standard 3456, nur 127.0.0.1)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, PORT, HOST, PUBLIC_DIR, UPLOAD_DIR, LOG_FILE } from './config.js';
import { Router } from './http/router.js';
import { sendError } from './http/helpers.js';
import { safeSegments, resolveInside, trySendFile, sendText } from './http/static.js';
import { initRepositories, closeRepositories, storageLabel } from './repositories/index.js';
import * as booksRoutes from './routes/books.js';
import * as categoriesRoutes from './routes/categories.js';
import * as ordersRoutes from './routes/orders.js';
import * as authRoutes from './routes/auth.js';
import * as uploadsRoutes from './routes/uploads.js';
import * as customersRoutes from './routes/customers.js';
import * as wishlistRoutes from './routes/wishlist.js';
import * as authorsRoutes from './routes/authors.js';
import { ensureDemoAuthor } from './services/authorService.js';

const router = new Router();
for (const mod of [booksRoutes, categoriesRoutes, ordersRoutes, authRoutes, uploadsRoutes, customersRoutes, wishlistRoutes, authorsRoutes]) {
  mod.register(router);
}

function logError(err, req) {
  const line = `[${new Date().toISOString()}] ${req?.method ?? ''} ${req?.url ?? ''} ${err?.stack || err}\n`;
  console.error(line.trim());
  fs.promises.appendFile(LOG_FILE, line, 'utf8').catch(() => {});
}

async function serveStatic(req, res, rawPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Methode nicht erlaubt.');
  }
  const segments = safeSegments(rawPath);
  if (!segments) return sendText(res, 400, 'Ungültiger Pfad.');
  // Versteckte Dateien/Ordner (.DS_Store, .git, .env …) nie ausliefern – weder aus public noch aus uploads.
  if (segments.some((s) => s.startsWith('.'))) return sendText(res, 404, 'Datei nicht gefunden.');

  // /uploads/* aus data/uploads (Dateinamen sind zufällig → lange cachebar)
  if (segments[0] === 'uploads') {
    const file = resolveInside(UPLOAD_DIR, segments.slice(1));
    if (file && segments.length > 1 && !segments[segments.length - 1].startsWith('.')
      && await trySendFile(req, res, file, { immutable: true })) return;
    return sendText(res, 404, 'Datei nicht gefunden.');
  }

  const file = resolveInside(PUBLIC_DIR, segments);
  if (file && segments.length > 0 && await trySendFile(req, res, file)) return;

  // Fehlende Datei mit Endung (z. B. /js/fehlt.js) → echtes 404 statt HTML,
  // sonst SPA-Fallback auf index.html (Hash-Router im Frontend).
  const last = segments[segments.length - 1] || '';
  if (last.includes('.') && last !== 'index.html') return sendText(res, 404, 'Datei nicht gefunden.');
  if (await trySendFile(req, res, path.join(PUBLIC_DIR, 'index.html'))) return;
  return sendText(res, 503, 'Das Frontend (app/public/index.html) fehlt noch.');
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    try {
      const rawPath = (req.url || '/').split('?')[0].split('#')[0];
      if (rawPath === '/api' || rawPath.startsWith('/api/')) {
        const url = new URL(req.url, 'http://localhost');
        return await router.handle(req, res, url);
      }
      return await serveStatic(req, res, rawPath);
    } catch (err) {
      logError(err, req);
      if (!res.headersSent) sendError(res, 500, 'Interner Serverfehler. Bitte später erneut versuchen.');
      else res.destroy();
    }
  });
}

export async function start({ port = PORT, host = HOST } = {}) {
  await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
  await initRepositories();
  await ensureDemoAuthor();
  const server = createAppServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
}

// Nur beim direkten Start (nicht beim Import in Tests) hochfahren.
function samePath(a, b) {
  const norm = (p) => { try { return fs.realpathSync(path.resolve(p)); } catch { return path.resolve(p); } };
  const x = norm(a); const y = norm(b);
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}
const isMain = !!process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
  try {
    const server = await start();
    const { port } = server.address();
    console.log(`Bücher der besonderen Art ${VERSION} – Shop läuft auf http://localhost:${port}`);
    console.log(`(Datenbank: ${storageLabel} – Beenden mit Strg+C)`);
    const stop = () => {
      server.close(() => closeRepositories().finally(() => process.exit(0)));
      server.closeAllConnections?.();
      setTimeout(() => process.exit(0), 1000).unref();
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (err) {
    if (err.code === 'EADDRINUSE') {
      console.error(`Fehler: Port ${PORT} ist bereits belegt. Läuft der Shop vielleicht schon in einem anderen Fenster?`);
      console.error(`Bitte das andere Programm beenden oder einen anderen Port wählen (Umgebungsvariable PORT, z. B. 3457).`);
      process.exit(2);
    }
    if (err.code === 'EACCES') {
      console.error(`Fehler: Keine Berechtigung, Port ${PORT} zu öffnen. Bitte einen anderen Port wählen.`);
      process.exit(2);
    }
    if (err.name === 'DatabaseError') {
      console.error(`Fehler: ${err.message}`);
      process.exit(3);
    }
    console.error('Der Shop konnte nicht gestartet werden:', err.message);
    process.exit(1);
  }
}
