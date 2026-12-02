// Autorinnen und Autoren: vorstellen (Konto + Profil), Buch einreichen, Status verfolgen;
// Admin prüft, nimmt an (Buch erscheint im Shop) oder lehnt ab; öffentliche Autorenseiten.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, isbn13 } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s?.stop(); });

const bearer = (token) => ({ headers: { Authorization: `Bearer ${token}` } });
const mails = async (email) => (await s.api('GET', '/api/postfach?email=' + encodeURIComponent(email))).json;
const BIO = 'Ich schreibe Gedichte über das Meer und die Berge – seit über zwanzig Jahren.';
const ANFRAGE = {
  title: 'Salz und Licht', category: 'Literatur', priceCents: 1890, copies: 12,
  description: 'Gedichte über das Meer, das Salz auf der Haut und die Sehnsucht nach Weite.',
  sample: 'Am Morgen ist das Meer noch grau.', message: 'Ich freue mich auf Ihre Antwort.',
};

let tom;
let anfrage;

describe('Autor stellt sich vor', () => {
  test('Registrierung prüft Vorstellung und Zugangsdaten', async () => {
    const r = await s.api('POST', '/api/autoren/registrieren', { name: '', email: 'x', password: 'kurz', bio: 'zu kurz' });
    assert.equal(r.status, 400);
    for (const f of ['name', 'email', 'password', 'bio']) assert.ok(r.json.fields[f], f);
  });

  test('Konto mit Vorstellung wird angelegt, Rolle „autor“, Willkommensmail', async () => {
    const r = await s.api('POST', '/api/autoren/registrieren', { name: 'Tom Feder', email: 'Tom@Example.de', password: 'Feder-1234', city: 'Kiel', bio: BIO });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.role, 'autor');
    assert.equal(r.json.author.email, 'tom@example.de');
    assert.ok(!('passwordHash' in r.json.author));
    tom = r.json.token;
    const me = await s.api('GET', '/api/auth/me', undefined, bearer(tom));
    assert.equal(me.json.role, 'autor');
    assert.equal(me.json.autor.city, 'Kiel');
    assert.ok((await mails('tom@example.de')).some((m) => /Willkommen/.test(m.subject)));
  });

  test('E-Mail nur einmal, Anmelden klappt, falsches Passwort nicht', async () => {
    assert.equal((await s.api('POST', '/api/autoren/registrieren', { name: 'Doppelt Feder', email: 'tom@example.de', password: 'Feder-1234', bio: BIO })).status, 409);
    assert.equal((await s.api('POST', '/api/autoren/anmelden', { email: 'tom@example.de', password: 'Feder-1234' })).status, 200);
    assert.equal((await s.api('POST', '/api/autoren/anmelden', { email: 'tom@example.de', password: 'falsch999' })).status, 401);
  });

  test('Vorstellung bearbeiten', async () => {
    const bad = await s.api('PUT', '/api/autoren/ich', { name: 'Tom Feder', bio: 'kurz', website: 'keine-url' }, bearer(tom));
    assert.equal(bad.status, 400);
    assert.ok(bad.json.fields.bio && bad.json.fields.website);
    const ok = await s.api('PUT', '/api/autoren/ich', { name: 'Tom Feder', city: 'Kiel', website: 'https://tomfeder.de', bio: BIO }, bearer(tom));
    assert.equal(ok.status, 200);
    assert.equal(ok.json.website, 'https://tomfeder.de');
  });
});

describe('Anfrage an den Shop', () => {
  test('nur mit Autorenkonto – Gast und Kunde bekommen 401', async () => {
    assert.equal((await s.api('POST', '/api/autoren/ich/anfragen', ANFRAGE)).status, 401);
    assert.equal((await s.api('GET', '/api/autoren/ich/anfragen', undefined, { kunde: true })).status, 401);
  });

  test('Pflichtfelder werden geprüft', async () => {
    const r = await s.api('POST', '/api/autoren/ich/anfragen', { title: '', priceCents: 5, copies: 0, isbn: '123', description: 'kurz' }, bearer(tom));
    assert.equal(r.status, 400);
    for (const f of ['title', 'category', 'priceCents', 'copies', 'isbn', 'description']) assert.ok(r.json.fields[f], f);
  });

  test('Anfrage wird eingereicht – mit Nummer, Status und Bestätigungsmail', async () => {
    const r = await s.api('POST', '/api/autoren/ich/anfragen', ANFRAGE, bearer(tom));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.match(r.json.number, /^ANF-\d{4}-\d{5}$/);
    assert.equal(r.json.status, 'eingereicht');
    assert.equal(r.json.timeline[0].done, true);
    anfrage = r.json;
    const list = await s.api('GET', '/api/autoren/ich/anfragen', undefined, bearer(tom));
    assert.deepEqual(list.json.map((x) => x.number), [anfrage.number]);
    assert.ok((await mails('tom@example.de')).some((m) => m.subject.includes(anfrage.number)));
  });

  test('fremde Anfragen sind nicht sichtbar', async () => {
    const demo = (await s.api('POST', '/api/autoren/wechseln')).json.token;
    assert.equal((await s.api('GET', `/api/autoren/ich/anfragen/${anfrage.number}`, undefined, bearer(demo))).status, 404);
  });
});

describe('Admin prüft Anfragen', () => {
  test('nur für Admins', async () => {
    assert.equal((await s.api('GET', '/api/anfragen', undefined, bearer(tom))).status, 401);
    assert.equal((await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'abgelehnt', note: 'Nein danke' }, bearer(tom))).status, 401);
  });

  test('Admin sieht Anfragen mit Vorstellung des Autors; Demo-Anfrage ist vorhanden', async () => {
    const r = await s.api('GET', '/api/anfragen', undefined, { admin: true });
    assert.equal(r.status, 200);
    const mine = r.json.find((x) => x.id === anfrage.id);
    assert.equal(mine.author.name, 'Tom Feder');
    assert.equal(mine.author.bio, BIO);
    assert.ok(r.json.some((x) => x.author?.email === 'autorin@demo.de'));
    const stats = await s.api('GET', '/api/stats', undefined, { admin: true });
    assert.equal(stats.json.openRequests, 2);
  });

  test('in Prüfung → Autor sieht neuen Status und bekommt Mail', async () => {
    const r = await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'in Prüfung' }, { admin: true });
    assert.equal(r.status, 200);
    assert.ok(r.json.reviewedAt);
    const own = await s.api('GET', `/api/autoren/ich/anfragen/${anfrage.number}`, undefined, bearer(tom));
    assert.equal(own.json.status, 'in Prüfung');
    assert.ok((await mails('tom@example.de')).some((m) => /wir lesen gerade/.test(m.subject)));
  });

  test('Ablehnen braucht eine Begründung; Annehmen braucht eine gültige ISBN', async () => {
    assert.equal((await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'abgelehnt' }, { admin: true })).status, 400);
    const noIsbn = await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'angenommen' }, { admin: true });
    assert.equal(noIsbn.status, 400);
    assert.ok(noIsbn.json.fields.isbn);
    const own = await s.api('GET', `/api/autoren/ich/anfragen/${anfrage.number}`, undefined, bearer(tom));
    assert.equal(own.json.status, 'in Prüfung', 'fehlgeschlagene Annahme ändert nichts');
  });

  let bookId;
  test('Annehmen legt das Buch an – mit angepasstem Preis und Bestand', async () => {
    const isbn = isbn13('978300000077');
    const r = await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'angenommen', note: 'Wunderbar!', book: { isbn, priceCents: 1990, stock: 8 } }, { admin: true });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.status, 'angenommen');
    bookId = r.json.bookId;
    const book = await s.api('GET', `/api/books/${bookId}`);
    assert.equal(book.json.title, 'Salz und Licht');
    assert.equal(book.json.author, 'Tom Feder');
    assert.equal(book.json.priceCents, 1990);
    assert.equal(book.json.stock, 8);
    assert.equal(book.json.authorProfile.name, 'Tom Feder');
    assert.ok(!('email' in book.json.authorProfile), 'E-Mail bleibt privat');
    assert.ok((await mails('tom@example.de')).some((m) => /kommt ins Sortiment/.test(m.subject)));
  });

  test('entschiedene Anfragen sind abgeschlossen', async () => {
    assert.equal((await s.api('PATCH', `/api/anfragen/${anfrage.id}`, { status: 'abgelehnt', note: 'Doch nicht' }, { admin: true })).status, 409);
    assert.equal((await s.api('POST', `/api/autoren/ich/anfragen/${anfrage.number}/zurueckziehen`, undefined, bearer(tom))).status, 409);
  });

  test('öffentliche Autorenseiten zeigen nur Autoren mit Büchern im Shop', async () => {
    const list = await s.api('GET', '/api/autoren');
    assert.deepEqual(list.json.map((a) => a.name), ['Tom Feder']);
    assert.equal(list.json[0].books[0].id, bookId);
    assert.ok(!('email' in list.json[0]));
    const tomId = list.json[0].id;
    assert.equal((await s.api('GET', `/api/autoren/${tomId}`)).json.books.length, 1);
    assert.equal((await s.api('GET', '/api/autoren/a_demo')).status, 404);
  });

  test('Namensänderung im Profil zieht den Autor des Buchs mit', async () => {
    await s.api('PUT', '/api/autoren/ich', { name: 'Tom Friedrich Feder', city: 'Kiel', bio: BIO }, bearer(tom));
    assert.equal((await s.api('GET', `/api/books/${bookId}`)).json.author, 'Tom Friedrich Feder');
  });
});

describe('Demo-Autorin und Zurückziehen', () => {
  test('Ein-Klick-Wechsel zur Demo-Autorin; offene Anfrage zurückziehen', async () => {
    const r = await s.api('POST', '/api/autoren/wechseln');
    assert.equal(r.status, 200);
    assert.equal(r.json.author.email, 'autorin@demo.de');
    const list = await s.api('GET', '/api/autoren/ich/anfragen', undefined, bearer(r.json.token));
    assert.equal(list.json.length, 1);
    const w = await s.api('POST', `/api/autoren/ich/anfragen/${list.json[0].number}/zurueckziehen`, undefined, bearer(r.json.token));
    assert.equal(w.status, 200);
    assert.equal(w.json.status, 'zurückgezogen');
    assert.equal((await s.api('GET', '/api/stats', undefined, { admin: true })).json.openRequests, 0);
  });

  test('Wechsel ist abschaltbar', async () => {
    const t = await startServer({ env: { BDA_ADMIN_OHNE_PASSWORT: 'false' } });
    try {
      assert.equal((await t.api('POST', '/api/autoren/wechseln')).status, 403);
      assert.equal((await t.api('POST', '/api/autoren/anmelden', { email: 'autorin@demo.de', password: 'autorin123' })).status, 200);
    } finally { await t.stop(); }
  });
});
