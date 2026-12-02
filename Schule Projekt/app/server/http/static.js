// Statische Dateien (app/public und /uploads) mit Schutz vor Pfad-Traversal.
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

export function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

/**
 * Zerlegt den rohen Anfragepfad sicher in Segmente.
 * Liefert null, wenn der Pfad unzulässig ist (.., Backslash, Nullbyte, Laufwerksangabe,
 * kaputte %-Kodierung) – auch in kodierter Form wie %2e%2e oder %5c.
 */
export function safeSegments(rawPath) {
  const parts = rawPath.split('/');
  const out = [];
  for (const part of parts) {
    if (part === '') continue;
    let seg;
    try {
      seg = decodeURIComponent(part);
    } catch {
      return null;
    }
    if (seg === '.' || seg === '..') return null;
    if (/[\\/\0:]/.test(seg)) return null; // Backslash (Windows-Trenner), kodierter Slash, Nullbyte, C:, ADS
    if (/^\.+$/.test(seg.trim())) return null; // "... " u. ä. (Windows schneidet Punkte/Leerzeichen ab)
    out.push(seg);
  }
  return out;
}

/** Löst Segmente unter root auf; null, wenn das Ergebnis außerhalb von root läge. */
export function resolveInside(root, segments) {
  const base = path.resolve(root);
  const target = path.resolve(base, ...segments);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

function cacheControlFor(file, immutable) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.html' || ext === '.htm' || ext === '.js' || ext === '.mjs' || ext === '.css' || ext === '.json') return 'no-cache';
  return immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
}

/** Versucht eine Datei zu senden. Rückgabe: true, wenn gesendet; false, wenn nicht vorhanden. */
export async function trySendFile(req, res, file, { immutable = false } = {}) {
  let stat;
  try {
    stat = await fs.promises.stat(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  res.writeHead(200, {
    'Content-Type': mimeFor(file),
    'Content-Length': stat.size,
    'Cache-Control': cacheControlFor(file, immutable),
    'Last-Modified': stat.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  await new Promise((resolve) => {
    const stream = fs.createReadStream(file);
    stream.on('error', () => { res.destroy(); resolve(); });
    stream.on('end', resolve);
    stream.pipe(res);
  });
  return true;
}

export function sendText(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
}
