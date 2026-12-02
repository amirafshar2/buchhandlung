// User Storys rund ums Kundenkonto: Registrieren (1), Anmelden (2), Passwort zurücksetzen (3),
// Adresse (13), Bestätigung (16), Historie (17), Bewerten (18/19), Merkliste (20), Tracking (21).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, CUSTOMER } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s?.stop(); });

const bearer = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const mails = async (email) => (await s.api('GET', '/api/postfach?email=' + encodeURIComponent(email))).json;

async function registrieren(name, email, password = 'Sicher-1234') {
  const r = await s.api('POST', '/api/kunden/registrieren', { name, email, password });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.token;
}

describe('Story 1: Registrieren', () => {
  test('Pflichtfelder werden geprüft', async () => {
    const r = await s.api('POST', '/api/kunden/registrieren', { name: '', email: 'kaputt', password: 'kurz' });
    assert.equal(r.status, 400);
    assert.ok(r.json.fields.name);
    assert.ok(r.json.fields.email);
    assert.match(r.json.fields.password, /mindestens 8/);
  });

  test('Konto wird erstellt, Passwort nicht im Klartext zurückgegeben', async () => {
    const r = await s.api('POST', '/api/kunden/registrieren', { name: 'Anna Lese', email: 'Anna@Example.de', password: 'Buecher-123' });
    assert.equal(r.status, 201);
    assert.equal(r.json.role, 'kunde');
    assert.equal(r.json.customer.email, 'anna@example.de');
    assert.ok(r.json.token);
    assert.ok(!JSON.stringify(r.json).includes('Buecher-123'));
    assert.ok(!('passwordHash' in r.json.customer));
    const me = await s.api('GET', '/api/auth/me', undefined, bearer(r.json.token));
    assert.equal(me.json.role, 'kunde');
    assert.equal(me.json.kunde.name, 'Anna Lese');
  });

  test('E-Mail darf nur einmal verwendet werden (auch in anderer Schreibweise)', async () => {
    const r = await s.api('POST', '/api/kunden/registrieren', { name: 'Zweite Anna', email: 'ANNA@example.de', password: 'Anders-1234' });
    assert.equal(r.status, 409);
    assert.ok(r.json.fields.email);
  });
});

describe('Story 2: Anmelden', () => {
  test('Login mit E-Mail und Passwort', async () => {
    const r = await s.api('POST', '/api/kunden/anmelden', { email: 'anna@example.de', password: 'Buecher-123' });
    assert.equal(r.status, 200);
    assert.equal(r.json.customer.name, 'Anna Lese');
  });

  test('Fehler bei falschen Daten – gleiche Meldung für unbekannte Adresse', async () => {
    const wrong = await s.api('POST', '/api/kunden/anmelden', { email: 'anna@example.de', password: 'falsch999' });
    const unknown = await s.api('POST', '/api/kunden/anmelden', { email: 'niemand@example.de', password: 'falsch999' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.json.error, unknown.json.error);
    const empty = await s.api('POST', '/api/kunden/anmelden', {});
    assert.equal(empty.status, 400);
  });

  test('Abmelden macht das Token ungültig', async () => {
    const { json } = await s.api('POST', '/api/kunden/anmelden', { email: 'anna@example.de', password: 'Buecher-123' });
    assert.equal((await s.api('POST', '/api/auth/logout', undefined, bearer(json.token))).status, 204);
    assert.equal((await s.api('GET', '/api/kunden/ich', undefined, bearer(json.token))).status, 401);
  });

  test('Ohne Konto keine Bestellung', async () => {
    const book = (await s.api('GET', '/api/books?inStock=1')).json.items[0];
    const r = await s.api('POST', '/api/orders', { items: [{ bookId: book.id, qty: 1 }], customer: CUSTOMER, payment: 'rechnung' }, { kunde: false });
    assert.equal(r.status, 401);
    assert.equal(r.json.needs, 'kunde');
  });
});

describe('Story 3: Passwort zurücksetzen', () => {
  test('E-Mail mit Link wird versendet, neues Passwort gilt, alter Link ist danach verbraucht', async () => {
    const r = await s.api('POST', '/api/kunden/passwort-vergessen', { email: 'anna@example.de' });
    assert.equal(r.status, 200);
    const [mail] = await mails('anna@example.de');
    assert.equal(mail.subject, 'Passwort zurücksetzen');
    const token = /token=([a-f0-9]{64})/.exec(mail.body)[1];
    assert.match(mail.body, new RegExp(`http://127\\.0\\.0\\.1:${s.port}/#/passwort-neu`));

    assert.equal((await s.api('POST', '/api/kunden/passwort-neu', { token, password: 'kurz' })).status, 400);
    const ok = await s.api('POST', '/api/kunden/passwort-neu', { token, password: 'Neues-Passwort1' });
    assert.equal(ok.status, 200);
    assert.equal((await s.api('POST', '/api/kunden/anmelden', { email: 'anna@example.de', password: 'Buecher-123' })).status, 401);
    assert.equal((await s.api('POST', '/api/kunden/anmelden', { email: 'anna@example.de', password: 'Neues-Passwort1' })).status, 200);
    assert.equal((await s.api('POST', '/api/kunden/passwort-neu', { token, password: 'Nochmal-12345' })).status, 400);
  });

  test('Unbekannte Adresse: gleiche Antwort, aber keine Mail', async () => {
    const r = await s.api('POST', '/api/kunden/passwort-vergessen', { email: 'unbekannt@example.de' });
    assert.equal(r.status, 200);
    assert.deepEqual(await mails('unbekannt@example.de'), []);
    assert.equal((await s.api('POST', '/api/kunden/passwort-neu', { token: 'a'.repeat(64), password: 'Egal-12345' })).status, 400);
  });
});

describe('Bestellen mit Konto (Story 13–17, 21)', () => {
  const ctx = {};

  test('Story 13: Adresse wird geprüft und im Konto gespeichert', async () => {
    ctx.token = await registrieren('Bert Bücherwurm', 'bert@example.de');
    const bad = await s.api('PUT', '/api/kunden/ich', { name: 'Bert Bücherwurm', zip: '12' }, bearer(ctx.token));
    assert.equal(bad.status, 400);
    assert.ok(bad.json.fields.zip);
    const ok = await s.api('PUT', '/api/kunden/ich', { name: 'Bert Bücherwurm', street: 'Lesestraße 3', zip: '50667', city: 'Köln' }, bearer(ctx.token));
    assert.equal(ok.status, 200);
    assert.equal((await s.api('GET', '/api/kunden/ich', undefined, bearer(ctx.token))).json.city, 'Köln');
  });

  test('Story 14–16: Bestellung mit Zahlungsart, Nummer und Bestätigungs-Mail', async () => {
    const book = (await s.api('GET', '/api/books?inStock=1&sort=price-asc')).json.items[0];
    ctx.book = book;
    const r = await s.api('POST', '/api/orders', {
      items: [{ bookId: book.id, qty: 1 }],
      customer: { name: 'Bert Bücherwurm', street: 'Neue Straße 9', zip: '50668', city: 'Köln' },
      shipping: 'express', payment: 'paypal-demo', saveAddress: true,
    }, bearer(ctx.token));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.match(r.json.number, /^BDA-\d{4}-\d{5}$/);
    assert.equal(r.json.payment, 'paypal-demo');
    assert.equal(r.json.customer.email, 'bert@example.de');
    assert.match(r.json.estimatedDelivery, /^\d{4}-\d{2}-\d{2}$/);
    ctx.order = r.json;

    const [mail] = await mails('bert@example.de');
    assert.equal(mail.subject, `Bestellbestätigung ${r.json.number}`);
    assert.ok(mail.body.includes(book.title));
    // Adresse aus der Bestellung wurde ins Konto übernommen
    assert.equal((await s.api('GET', '/api/kunden/ich', undefined, bearer(ctx.token))).json.street, 'Neue Straße 9');
  });

  test('Story 17: Bestellhistorie zeigt nur eigene Bestellungen mit Datum und Status', async () => {
    const list = await s.api('GET', '/api/kunden/ich/bestellungen', undefined, bearer(ctx.token));
    assert.equal(list.status, 200);
    assert.equal(list.json.length, 1);
    assert.equal(list.json[0].number, ctx.order.number);
    assert.ok(list.json[0].createdAt);
    assert.equal(list.json[0].statusLabel, 'Eingegangen');
    const other = await registrieren('Clara Fremd', 'clara@example.de');
    assert.deepEqual((await s.api('GET', '/api/kunden/ich/bestellungen', undefined, bearer(other))).json, []);
    assert.equal((await s.api('GET', `/api/kunden/ich/bestellungen/${ctx.order.number}`, undefined, bearer(other))).status, 404);
    assert.equal((await s.api('GET', '/api/kunden/ich/bestellungen')).status, 401);
  });

  test('Story 21: Versandstatus aktualisiert sich, Lieferdatum sichtbar, Kunde bekommt Mail', async () => {
    const p = await s.api('PATCH', `/api/orders/${ctx.order.id}`, { status: 'versendet' }, { admin: true });
    assert.equal(p.status, 200);
    const o = (await s.api('GET', `/api/kunden/ich/bestellungen/${ctx.order.number}`, undefined, bearer(ctx.token))).json;
    assert.equal(o.status, 'versendet');
    assert.ok(o.shippedAt);
    assert.match(o.estimatedDelivery, /^\d{4}-\d{2}-\d{2}$/);
    const steps = Object.fromEntries(o.tracking.map((t) => [t.status, t]));
    assert.ok(steps.eingegangen.done && steps.versendet.done && steps.versendet.current);
    assert.ok(!steps.zugestellt.done);
    const [mail] = await mails('bert@example.de');
    assert.match(mail.subject, /Versendet/);

    await s.api('PATCH', `/api/orders/${ctx.order.id}`, { status: 'zugestellt' }, { admin: true });
    const done = (await s.api('GET', `/api/kunden/ich/bestellungen/${ctx.order.number}`, undefined, bearer(ctx.token))).json;
    assert.equal(done.statusLabel, 'Zugestellt');
    assert.ok(done.tracking.every((t) => t.done));
    const storno = await s.api('PATCH', `/api/orders/${ctx.order.id}`, { status: 'storniert' }, { admin: true });
    assert.equal(storno.status, 409);
  });

  test('Story 18/19: Sterne vergeben, Kommentar lesen, Durchschnitt sichtbar', async () => {
    const id = ctx.book.id;
    assert.equal((await s.api('POST', `/api/books/${id}/bewertungen`, { stars: 5 })).status, 401);
    assert.equal((await s.api('POST', `/api/books/${id}/bewertungen`, { stars: 7 }, bearer(ctx.token))).status, 400);
    const r1 = await s.api('POST', `/api/books/${id}/bewertungen`, { stars: 5, comment: 'Wunderbar erhalten.' }, bearer(ctx.token));
    assert.equal(r1.status, 201);
    const clara = (await s.api('POST', '/api/kunden/anmelden', { email: 'clara@example.de', password: 'Sicher-1234' })).json.token;
    await s.api('POST', `/api/books/${id}/bewertungen`, { stars: 2, comment: 'Nicht meins.' }, bearer(clara));
    // Zweite Bewertung desselben Kunden ersetzt die erste
    await s.api('POST', `/api/books/${id}/bewertungen`, { stars: 4, comment: 'Doch ganz gut.' }, bearer(clara));

    const list = (await s.api('GET', `/api/books/${id}/bewertungen`, undefined, bearer(ctx.token))).json;
    assert.equal(list.count, 2);
    assert.equal(list.average, 4.5);
    assert.ok(list.items.some((x) => x.comment === 'Doch ganz gut.' && x.authorName === 'Clara Fremd' && !x.own));
    assert.ok(list.items.some((x) => x.own && x.stars === 5));
    assert.deepEqual((await s.api('GET', `/api/books/${id}`)).json.rating, { average: 4.5, count: 2 });
    const inList = (await s.api('GET', '/api/books?pageSize=100')).json.items.find((b) => b.id === id);
    assert.equal(inList.rating.count, 2);
  });

  test('Story 20: Merkliste speichern, anzeigen, entfernen', async () => {
    const [a, b] = (await s.api('GET', '/api/books?sort=title')).json.items;
    assert.equal((await s.api('POST', '/api/merkliste', { bookId: a.id })).status, 401);
    assert.equal((await s.api('POST', '/api/merkliste', { bookId: a.id }, bearer(ctx.token))).status, 201);
    assert.equal((await s.api('POST', '/api/merkliste', { bookId: a.id }, bearer(ctx.token))).status, 200); // schon drauf
    assert.equal((await s.api('POST', '/api/merkliste', { bookId: b.id }, bearer(ctx.token))).status, 201);
    assert.equal((await s.api('POST', '/api/merkliste', { bookId: 'b_gibtsnicht' }, bearer(ctx.token))).status, 404);

    let list = (await s.api('GET', '/api/merkliste', undefined, bearer(ctx.token))).json;
    assert.deepEqual(list.map((e) => e.bookId).sort(), [a.id, b.id].sort());
    assert.equal(list.find((e) => e.bookId === a.id).book.title, a.title);

    // Gespeichert im Konto: gilt auch nach neuer Anmeldung
    const again = (await s.api('POST', '/api/kunden/anmelden', { email: 'bert@example.de', password: 'Sicher-1234' })).json.token;
    assert.equal((await s.api('GET', '/api/merkliste', undefined, bearer(again))).json.length, 2);

    assert.equal((await s.api('DELETE', `/api/merkliste/${a.id}`, undefined, bearer(ctx.token))).status, 204);
    list = (await s.api('GET', '/api/merkliste', undefined, bearer(ctx.token))).json;
    assert.deepEqual(list.map((e) => e.bookId), [b.id]);

    // Gelöschtes Buch verschwindet auch von der Merkliste
    assert.equal((await s.api('DELETE', `/api/books/${b.id}`, undefined, { admin: true })).status, 204);
    assert.deepEqual((await s.api('GET', '/api/merkliste', undefined, bearer(ctx.token))).json, []);
  });

  test('Postfach verlangt eine gültige Adresse', async () => {
    assert.equal((await s.api('GET', '/api/postfach')).status, 400);
  });
});
