// Gemeinsame Testhilfen: Server als Kindprozess auf Zufallsport in einem Temp-Datenordner starten.
// Funktioniert unter macOS und Windows (kein Shell-Aufruf, Pfade über node:path).
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

export const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(APP_DIR, 'server', 'server.js');

// Speicherart der Tests: „npm test“ → JSON-Dateien, „npm run test:sql“ → dieselbe SQL-Schicht wie
// bei MySQL, aber mit dem eingebauten SQLite (kein MySQL-Server nötig).
export const TEST_DB = process.env.BDA_TEST_DB || (process.env.npm_lifecycle_event === 'test:sql' ? 'sqlite' : 'json');

export const TEST_KUNDE = { name: 'Erika Mustermann', email: 'erika@example.de', password: 'Geheim-123' };

/** Startet einen frischen Server. Rückgabe: { base, port, root, dataDir, publicDir, api, raw, stop } */
export async function startServer({ env = {}, port = 0 } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bda-test-'));
  const dataDir = path.join(root, 'data');
  const publicDir = path.join(root, 'public');
  await fs.mkdir(path.join(publicDir, 'js'), { recursive: true });
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(publicDir, 'index.html'), '<!doctype html><title>Testshop</title><p>SPA</p>');
  await fs.writeFile(path.join(publicDir, 'js', 'app.js'), 'export const x = 1;\n');
  await fs.writeFile(path.join(publicDir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await fs.writeFile(path.join(publicDir, 'font.woff2'), Buffer.from('wOF2'));
  await fs.writeFile(path.join(root, 'geheim.txt'), 'GEHEIM');

  const child = spawn(process.execPath, [SERVER], {
    cwd: APP_DIR,
    env: { ...process.env, PORT: String(port), BDA_DATA_DIR: dataDir, BDA_PUBLIC_DIR: publicDir, BDA_DB: TEST_DB, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  let err = '';
  child.stderr.on('data', (d) => { err += d; });

  const actualPort = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server startete nicht:\n${out}\n${err}`)), 10_000);
    child.stdout.on('data', (d) => {
      out += d;
      const m = /Shop läuft auf http:\/\/localhost:(\d+)/.exec(out);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Server beendet (Code ${code}):\n${out}\n${err}`)); });
  });

  const base = `http://127.0.0.1:${actualPort}`;
  let token = null;
  let kundeToken = null;

  /** Test-Kundenkonto anlegen (bzw. anmelden) und Token merken. */
  async function kunde() {
    if (kundeToken) return kundeToken;
    const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    let r = await post('/api/kunden/registrieren', TEST_KUNDE);
    if (r.status === 409) r = await post('/api/kunden/anmelden', TEST_KUNDE);
    kundeToken = (await r.json()).token;
    return kundeToken;
  }

  /**
   * JSON-Anfrage; opts.admin = true hängt das Admin-Token an, opts.kunde = true das Kunden-Token.
   * Bestellungen (POST /api/orders) laufen ohne eigene Header automatisch als Test-Kunde,
   * außer opts.kunde === false.
   */
  async function api(method, p, body, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const asKunde = opts.kunde === true
      || (opts.kunde !== false && !opts.admin && !opts.headers && method === 'POST' && p === '/api/orders');
    if (asKunde) headers.Authorization = `Bearer ${await kunde()}`;
    if (opts.admin) {
      if (!token) {
        const r = await fetch(base + '/api/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'admin' }),
        });
        token = (await r.json()).token;
      }
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* kein JSON */ }
    return { status: res.status, headers: res.headers, json, text };
  }

  /** Roh-Anfrage, bei der der Pfad NICHT normalisiert wird (für Traversal-Tests). */
  function raw(rawPath, method = 'GET') {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: actualPort, path: rawPath, method }, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: data }));
      });
      req.on('error', reject);
      req.end();
    });
  }

  async function stop() {
    if (child.exitCode === null) {
      const exited = new Promise((r) => child.once('exit', r));
      child.kill();
      await exited;
    }
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  return { base, port: actualPort, root, dataDir, publicDir, api, raw, stop, kunde, child, output: () => out + err };
}

/** Berechnet eine gültige ISBN-13 aus 12 Ziffern. */
export function isbn13(first12) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(first12[i]) * (i % 2 ? 3 : 1);
  return first12 + ((10 - (s % 10)) % 10);
}

export const CUSTOMER = { name: 'Erika Mustermann', email: 'erika@example.de', street: 'Hauptstraße 1', zip: '10115', city: 'Berlin' };

export function order(items, extra = {}) {
  return { items, customer: CUSTOMER, shipping: 'standard', payment: 'rechnung', ...extra };
}
