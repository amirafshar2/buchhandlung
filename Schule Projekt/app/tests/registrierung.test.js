// Bug-Fixes Registrierung (Story 1): Name, Passwort und E-Mail werden streng geprüft –
// auf dem Server (verbindlich) und im Browser mit genau denselben Regeln.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as server from '../server/services/validation.js';
import { startServer } from './helpers.js';

globalThis.window ??= globalThis;
globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };
const browser = await import('../public/js/format.js');

const NAMEN_OK = ['Anna Müller', 'Anna-Lena O\'Brien', 'José García', 'Li Na', 'Hans-Peter von der Heide', '  Erika   Mustermann  '];
const NAMEN_FALSCH = ['', 'A', 'Anna', 'Anna M', 'A B', '123', 'Anna1 Müller', 'Anna Müller!', '#$% ab', 'Anna_Müller Test', 'Anna -Müller', 'Anna Müller-'];
const PW_OK = ['Geheim-123', 'Sommer#2026', 'Ä-bc1234x'];
const PW_FALSCH = ['', 'aaaaaaaa', '12345678', 'geheim123', 'Geheim123', 'GEHEIM-123', 'geheim-123', 'Ge-1', 'Geheim 123'];
const MAILS_OK = ['user.name@example.com', 'a_b-c@sub.example.de', 'Tom@Example.de', 'x1@mail-server.org'];
const MAILS_FALSCH = ['user%name@example.com', 'user+tag@example.com', 'us!er@example.com', 'user#1@example.de', '.anna@example.de',
  'anna.@example.de', 'an..na@example.de', 'anna@example', 'anna@-example.de', 'anna@example.d', 'anna müller@example.de', 'anna@exa_mple.de'];

describe('Regeln (Server und Browser gleich)', () => {
  test('Bug 1: Vor- und Nachname', () => {
    for (const n of NAMEN_OK) {
      assert.equal(server.checkPersonName(n), null, `Server lehnt „${n}“ ab`);
      assert.equal(browser.checkPersonName(n), null, `Browser lehnt „${n}“ ab`);
    }
    for (const n of NAMEN_FALSCH) {
      assert.ok(server.checkPersonName(n), `Server nimmt „${n}“ an`);
      assert.equal(browser.checkPersonName(n), server.checkPersonName(n), `Browser meldet bei „${n}“ etwas anderes`);
    }
  });

  test('Bug 2: Passwort mit Groß-/Kleinbuchstabe, Ziffer, Sonderzeichen', () => {
    for (const p of PW_OK) {
      assert.equal(server.checkPassword(p), null, `Server lehnt „${p}“ ab`);
      assert.equal(browser.checkPassword(p), null, `Browser lehnt „${p}“ ab`);
    }
    for (const p of PW_FALSCH) {
      assert.ok(server.checkPassword(p), `Server nimmt „${p}“ an`);
      assert.equal(browser.checkPassword(p), server.checkPassword(p), `Browser meldet bei „${p}“ etwas anderes`);
    }
    assert.match(server.checkPassword('geheim123'), /Großbuchstaben.*Sonderzeichen/);
  });

  test('Bug 3: E-Mail ohne unzulässige Zeichen', () => {
    for (const m of MAILS_OK) {
      assert.equal(server.EMAIL_RE.test(m), true, `Server lehnt ${m} ab`);
      assert.equal(browser.isValidEmail(m), true, `Browser lehnt ${m} ab`);
    }
    for (const m of MAILS_FALSCH) {
      assert.equal(server.EMAIL_RE.test(m), false, `Server nimmt ${m} an`);
      assert.equal(browser.isValidEmail(m), false, `Browser nimmt ${m} an`);
    }
  });
});

describe('Registrierung über die API', () => {
  let s;
  before(async () => { s = await startServer(); });
  after(() => s?.stop());

  const reg = (data) => s.api('POST', '/api/kunden/registrieren', { name: 'Erika Mustermann', email: 'erika.m@example.de', password: 'Geheim-123', ...data });

  test('ungültiger Name → 400 mit Fehler am Feld', async () => {
    for (const name of ['A', '123', 'Anna', 'Anna1 Müller']) {
      const r = await reg({ name, email: 'name.test@example.de' });
      assert.equal(r.status, 400, name);
      assert.ok(r.json.fields?.name, name);
    }
  });

  test('einfaches Passwort → 400', async () => {
    for (const password of ['aaaaaaaa', 'geheim123', 'Geheim123']) {
      const r = await reg({ password, email: 'pw.test@example.de' });
      assert.equal(r.status, 400, password);
      assert.ok(r.json.fields?.password, password);
    }
  });

  test('user%name@example.com → 400', async () => {
    const r = await reg({ email: 'user%name@example.com' });
    assert.equal(r.status, 400);
    assert.ok(r.json.fields?.email);
  });

  test('gültige Daten → 201, Name wird bereinigt gespeichert', async () => {
    const r = await reg({ name: '  Erika   Mustermann ' });
    assert.ok([200, 201].includes(r.status), JSON.stringify(r.json));
    assert.equal(r.json.customer.name, 'Erika Mustermann');
  });

  test('Autoren: gleiche Regeln bei der Registrierung', async () => {
    const BIO = 'Ich schreibe Romane über kleine Städte und große Gefühle.';
    const r = await s.api('POST', '/api/autoren/registrieren', { name: 'X', email: 'a%b@example.de', password: 'einfach12', bio: BIO });
    assert.equal(r.status, 400);
    for (const feld of ['name', 'email', 'password']) assert.ok(r.json.fields?.[feld], feld);
  });

  test('Passwort neu setzen verlangt ebenfalls ein sicheres Passwort', async () => {
    assert.equal((await s.api('POST', '/api/kunden/passwort-neu', { token: 'a'.repeat(64), password: 'einfach12' })).status, 400);
  });
});
