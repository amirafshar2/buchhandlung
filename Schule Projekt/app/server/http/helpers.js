// Hilfsfunktionen für HTTP: JSON-Body lesen, JSON/Fehler senden.
import { BODY_LIMIT_BYTES } from '../config.js';
import { HttpError } from '../services/errors.js';

export function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

export function sendNoContent(res) {
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

/** Fehlerformat laut Vertrag: { error: "Text auf Deutsch", fields?: {...} } (+ optionale Zusatzfelder). */
export function sendError(res, status, message, fields, extra) {
  const payload = { error: message };
  if (fields && Object.keys(fields).length) payload.fields = fields;
  if (extra) Object.assign(payload, extra);
  sendJson(res, status, payload);
}

/** Liest den Body als JSON (Limit 8 MB). Leerer Body → {}. */
export function readJsonBody(req, limit = BODY_LIMIT_BYTES) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      req.resume();
      reject(new HttpError(413, 'Die Anfrage ist zu groß (max. 8 MB).'));
      return;
    }
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > limit) {
        failed = true;
        reject(new HttpError(413, 'Die Anfrage ist zu groß (max. 8 MB).'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      const text = Buffer.concat(chunks).toString('utf8').replace(/^﻿/, '').trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError(400, 'Ungültiges JSON im Anfrage-Body.'));
      }
    });
    req.on('error', reject);
  });
}
