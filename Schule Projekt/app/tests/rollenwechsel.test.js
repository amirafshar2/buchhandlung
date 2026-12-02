// Rollenwechsel Gast ↔ Admin ohne Passwort (ab Version 1.1.0) und Versionsangabe.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, APP_DIR, TEST_DB } from './helpers.js';

const pkgVersion = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version;

describe('Wechsel ohne Passwort – eingeschaltet', () => {
  let s;
  after(async () => { await s?.stop(); });

  test('POST /api/auth/wechseln liefert ein gültiges Admin-Token', async () => {
    s = await startServer({ env: { BDA_ADMIN_OHNE_PASSWORT: 'true' } });
    const r = await s.api('POST', '/api/auth/wechseln');
    assert.equal(r.status, 200);
    assert.equal(r.json.role, 'admin');
    const headers = { Authorization: `Bearer ${r.json.token}` };
    assert.equal((await s.api('GET', '/api/auth/me', undefined, { headers })).json.role, 'admin');
    assert.equal((await s.api('GET', '/api/orders', undefined, { headers })).status, 200);
  });

  test('Zurück zu Gast: Token nach Logout ungültig', async () => {
    const { json } = await s.api('POST', '/api/auth/wechseln');
    const headers = { Authorization: `Bearer ${json.token}` };
    assert.equal((await s.api('POST', '/api/auth/logout', undefined, { headers })).status, 204);
    assert.equal((await s.api('GET', '/api/orders', undefined, { headers })).status, 401);
  });

  test('/api/info und /api/auth/me melden Schalter und Version', async () => {
    const info = await s.api('GET', '/api/info');
    assert.equal(info.json.version, pkgVersion);
    assert.equal(info.json.adminOhnePasswort, true);
    assert.equal(info.json.datenbank, TEST_DB);
    assert.equal((await s.api('GET', '/api/auth/me')).json.adminOhnePasswort, true);
    assert.match(s.output(), new RegExp(`Bücher der besonderen Art ${pkgVersion.replace(/\./g, '\\.')}`));
  });

  test('Passwort-Login bleibt unverändert streng', async () => {
    assert.equal((await s.api('POST', '/api/auth/login', { password: 'falsch' })).status, 401);
  });
});

describe('Wechsel ohne Passwort – abgeschaltet', () => {
  let s;
  after(async () => { await s?.stop(); });

  test('POST /api/auth/wechseln gibt 403, Passwort-Login funktioniert', async () => {
    s = await startServer({ env: { BDA_ADMIN_OHNE_PASSWORT: 'false' } });
    const r = await s.api('POST', '/api/auth/wechseln');
    assert.equal(r.status, 403);
    assert.match(r.json.error, /abgeschaltet/);
    assert.equal((await s.api('GET', '/api/info')).json.adminOhnePasswort, false);
    assert.equal((await s.api('POST', '/api/auth/login', { password: 'admin' })).status, 200);
  });
});
