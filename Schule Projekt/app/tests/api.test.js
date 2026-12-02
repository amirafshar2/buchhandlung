import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { startServer, isbn13, TEST_DB } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s?.stop(); });

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('Start', () => {
  test('Laufzeitdateien werden aus seed/ angelegt', { skip: TEST_DB !== 'json' && 'nur im JSON-Betrieb' }, async () => {
    const books = JSON.parse(await fs.readFile(path.join(s.dataDir, 'books.json'), 'utf8'));
    const orders = JSON.parse(await fs.readFile(path.join(s.dataDir, 'orders.json'), 'utf8'));
    assert.equal(books.length, 24);
    assert.deepEqual(orders, []);
    await fs.access(path.join(s.dataDir, 'uploads'));
  });
});

describe('Bücher: Liste, Suche, Filter, Sortierung', () => {
  test('Standardliste mit Seitenangaben', async () => {
    const r = await s.api('GET', '/api/books');
    assert.equal(r.status, 200);
    assert.equal(r.json.total, 24);
    assert.equal(r.json.page, 1);
    assert.equal(r.json.pageSize, 24);
    assert.equal(r.json.items.length, 24);
  });

  test('Paginierung', async () => {
    const p1 = await s.api('GET', '/api/books?sort=title&pageSize=10&page=1');
    const p3 = await s.api('GET', '/api/books?sort=title&pageSize=10&page=3');
    assert.equal(p1.json.items.length, 10);
    assert.equal(p3.json.items.length, 4);
    assert.equal(p3.json.total, 24);
  });

  test('Umlaut-Suche: Gödel / Goedel / godel / GÖDEL', async () => {
    for (const q of ['Gödel', 'Goedel', 'godel', 'GÖDEL']) {
      const r = await s.api('GET', '/api/books?q=' + encodeURIComponent(q));
      assert.equal(r.json.total, 1, q);
      assert.equal(r.json.items[0].author, 'Douglas R. Hofstadter');
    }
    const wb = await s.api('GET', '/api/books?q=woerterbuch');
    assert.equal(wb.json.total, 2);
    const ss = await s.api('GET', '/api/books?q=' + encodeURIComponent('Straße'));
    assert.equal(ss.status, 200);
  });

  test('Suche in Autor, ISBN (mit/ohne Bindestriche) und Beschreibung; mehrere Wörter = UND', async () => {
    assert.equal((await s.api('GET', '/api/books?q=wittgenstein')).json.total, 1);
    const seed = (await s.api('GET', '/api/books?q=musil')).json.items[0];
    const digits = seed.isbn.replace(/-/g, '');
    assert.equal((await s.api('GET', '/api/books?q=' + digits)).json.items[0].id, seed.id);
    assert.equal((await s.api('GET', '/api/books?q=' + encodeURIComponent(seed.isbn))).json.items[0].id, seed.id);
    assert.equal((await s.api('GET', '/api/books?q=Radiolarien')).json.total, 1); // nur in Beschreibung
    assert.equal((await s.api('GET', '/api/books?q=Sebald%20Saturn')).json.total, 1);
    assert.equal((await s.api('GET', '/api/books?q=Sebald%20Hilbert')).json.total, 0);
  });

  test('Relevanz: Titeltreffer vor Beschreibungstreffer', async () => {
    const r = await s.api('GET', '/api/books?q=kapitalismus');
    assert.ok(r.json.total >= 2);
    assert.match(r.json.items[0].title, /Kapitalismus/);
  });

  test('Filter: Fach, Preis (Euro, Komma erlaubt), nur lieferbar', async () => {
    const cat = await s.api('GET', '/api/books?category=' + encodeURIComponent('Kunst & Design'));
    assert.equal(cat.json.total, 3);
    assert.ok(cat.json.items.every((b) => b.category === 'Kunst & Design'));
    const min = await s.api('GET', '/api/books?minPrice=100');
    assert.ok(min.json.items.every((b) => b.priceCents >= 10000));
    assert.equal(min.json.total, 2);
    const max = await s.api('GET', '/api/books?maxPrice=13,00');
    assert.ok(max.json.items.every((b) => b.priceCents <= 1300));
    assert.equal(max.json.total, 2);
    const range = await s.api('GET', '/api/books?minPrice=20&maxPrice=30');
    assert.ok(range.json.items.every((b) => b.priceCents >= 2000 && b.priceCents <= 3000));
    const stock = await s.api('GET', '/api/books?inStock=1');
    assert.ok(stock.json.items.every((b) => b.stock > 0));
    assert.equal(stock.json.total, 21);
  });

  test('Sortierung: Preis auf/ab, Titel, neueste', async () => {
    const asc = (await s.api('GET', '/api/books?sort=price-asc')).json.items.map((b) => b.priceCents);
    assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
    const desc = (await s.api('GET', '/api/books?sort=price-desc')).json.items.map((b) => b.priceCents);
    assert.deepEqual(desc, [...desc].sort((a, b) => b - a));
    const titles = (await s.api('GET', '/api/books?sort=title')).json.items.map((b) => b.title);
    assert.deepEqual(titles, [...titles].sort(new Intl.Collator('de').compare));
    const newest = (await s.api('GET', '/api/books?sort=newest')).json.items.map((b) => b.createdAt);
    assert.deepEqual(newest, [...newest].sort().reverse());
  });

  test('Einzelbuch und 404', async () => {
    const first = (await s.api('GET', '/api/books')).json.items[0];
    const r = await s.api('GET', '/api/books/' + first.id);
    assert.equal(r.status, 200);
    assert.equal(r.json.id, first.id);
    const nf = await s.api('GET', '/api/books/b_nichtda');
    assert.equal(nf.status, 404);
    assert.equal(typeof nf.json.error, 'string');
  });
});

describe('Fächer', () => {
  test('alphabetisch mit Anzahl', async () => {
    const r = await s.api('GET', '/api/categories');
    assert.equal(r.status, 200);
    const names = r.json.map((c) => c.name);
    assert.deepEqual(names, [...names].sort(new Intl.Collator('de').compare));
    assert.equal(r.json.length, 8);
    assert.equal(r.json.find((c) => c.name === 'Philosophie').count, 3);
    assert.equal(r.json.reduce((sum, c) => sum + c.count, 0), 24);
  });
});

describe('Admin-Schutz und Anmeldung', () => {
  test('401 ohne bzw. mit falschem Token', async () => {
    const book = { title: 'X', author: 'Y', category: 'Literatur', isbn: isbn13('978300000001'), priceCents: 1, stock: 1 };
    const cases = [
      ['POST', '/api/books', book], ['PUT', '/api/books/b_x', { stock: 1 }], ['DELETE', '/api/books/b_x'],
      ['GET', '/api/orders'], ['PATCH', '/api/orders/o_x', { status: 'versendet' }], ['GET', '/api/stats'],
      ['POST', '/api/uploads', { filename: 'a.png', dataUrl: 'data:image/png;base64,' + PNG_1PX }],
    ];
    for (const [m, p, body] of cases) {
      const r = await s.api(m, p, body);
      assert.equal(r.status, 401, `${m} ${p}`);
      assert.equal(typeof r.json.error, 'string');
      const r2 = await s.api(m, p, body, { headers: { Authorization: 'Bearer falsch' } });
      assert.equal(r2.status, 401, `${m} ${p} (falsches Token)`);
    }
  });

  test('Login, me, Logout', async () => {
    const bad = await s.api('POST', '/api/auth/login', { password: 'falsch' });
    assert.equal(bad.status, 401);
    assert.equal((await s.api('GET', '/api/auth/me')).json.role, 'gast');
    const ok = await s.api('POST', '/api/auth/login', { password: 'admin' });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.role, 'admin');
    assert.match(ok.json.token, /^[0-9a-f]{64}$/);
    const auth = { headers: { Authorization: 'Bearer ' + ok.json.token } };
    assert.equal((await s.api('GET', '/api/auth/me', undefined, auth)).json.role, 'admin');
    assert.equal((await s.api('POST', '/api/auth/logout', undefined, auth)).status, 204);
    assert.equal((await s.api('GET', '/api/auth/me', undefined, auth)).json.role, 'gast');
    assert.equal((await s.api('GET', '/api/stats', undefined, auth)).status, 401);
  });
});

describe('Bücher CRUD (Admin)', () => {
  test('anlegen, ändern, löschen', async () => {
    const input = {
      title: '  Die Wolkenkratzer-Fibel ', author: 'Anonym', category: 'Kunst & Design',
      isbn: '978-3-16-148410-0', priceCents: 1999, stock: 3, description: 'Test',
    };
    const created = await s.api('POST', '/api/books', input, { admin: true });
    assert.equal(created.status, 201);
    assert.match(created.json.id, /^b_[0-9a-f]{8}$/);
    assert.equal(created.json.title, 'Die Wolkenkratzer-Fibel');
    assert.equal(created.json.cover, '');
    assert.ok(created.json.createdAt && created.json.updatedAt);
    const id = created.json.id;

    const cats = await s.api('GET', '/api/categories');
    assert.equal(cats.json.find((c) => c.name === 'Kunst & Design').count, 4);

    const upd = await s.api('PUT', '/api/books/' + id, { priceCents: 2500 }, { admin: true });
    assert.equal(upd.status, 200);
    assert.equal(upd.json.priceCents, 2500);
    assert.equal(upd.json.title, 'Die Wolkenkratzer-Fibel'); // Teilaktualisierung lässt Rest stehen

    const badUpd = await s.api('PUT', '/api/books/' + id, { isbn: '978-3-16-148410-9' }, { admin: true });
    assert.equal(badUpd.status, 400);
    assert.ok(badUpd.json.fields.isbn);

    assert.equal((await s.api('PUT', '/api/books/b_nichtda', { stock: 1 }, { admin: true })).status, 404);
    assert.equal((await s.api('DELETE', '/api/books/' + id, undefined, { admin: true })).status, 204);
    assert.equal((await s.api('GET', '/api/books/' + id)).status, 404);
    assert.equal((await s.api('DELETE', '/api/books/' + id, undefined, { admin: true })).status, 404);
  });

  test('Validierungsfehler liefern 400 mit fields', async () => {
    const r = await s.api('POST', '/api/books', { title: '', isbn: '123', priceCents: -5, stock: 'viel' }, { admin: true });
    assert.equal(r.status, 400);
    assert.equal(typeof r.json.error, 'string');
    for (const f of ['title', 'author', 'category', 'isbn', 'priceCents', 'stock']) assert.ok(r.json.fields[f], f);
  });

  test('ungültiges JSON → 400, unbekannte API → 404 JSON, falsche Methode → 405', async () => {
    const res = await fetch(s.base + '/api/kunden/anmelden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{kaputt' });
    assert.equal(res.status, 400);
    assert.ok((await res.json()).error);
    const nf = await s.api('GET', '/api/gibtsnicht');
    assert.equal(nf.status, 404);
    assert.match(nf.headers.get('content-type'), /application\/json/);
    assert.equal((await s.api('DELETE', '/api/categories')).status, 405);
  });
});

describe('Uploads', () => {
  test('PNG wird gespeichert und ausgeliefert', async () => {
    const r = await s.api('POST', '/api/uploads', { filename: 'cover.png', dataUrl: 'data:image/png;base64,' + PNG_1PX }, { admin: true });
    assert.equal(r.status, 201);
    assert.match(r.json.url, /^\/uploads\/[\w-]+\.png$/);
    const img = await fetch(s.base + r.json.url);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), Buffer.from(PNG_1PX, 'base64'));
    // Als Cover eintragbar
    const first = (await s.api('GET', '/api/books')).json.items[0];
    const upd = await s.api('PUT', '/api/books/' + first.id, { cover: r.json.url }, { admin: true });
    assert.equal(upd.json.cover, r.json.url);
  });

  test('falsche Typen werden abgelehnt', async () => {
    const svg = await s.api('POST', '/api/uploads', { filename: 'x.svg', dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64') }, { admin: true });
    assert.equal(svg.status, 415);
    const gif = await s.api('POST', '/api/uploads', { filename: 'x.gif', dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, { admin: true });
    assert.equal(gif.status, 415);
    // Typ behauptet PNG, Inhalt ist Text
    const fake = await s.api('POST', '/api/uploads', { filename: 'x.png', dataUrl: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') }, { admin: true });
    assert.equal(fake.status, 415);
    const none = await s.api('POST', '/api/uploads', { filename: 'x.png', dataUrl: 'kein-data-url' }, { admin: true });
    assert.equal(none.status, 400);
  });

  test('zu groß (> 5 MB) wird abgelehnt', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 10);
    Buffer.from(PNG_1PX, 'base64').copy(big);
    const r = await s.api('POST', '/api/uploads', { filename: 'big.png', dataUrl: 'data:image/png;base64,' + big.toString('base64') }, { admin: true });
    assert.equal(r.status, 413);
  });
});

describe('Statische Dateien und Pfad-Traversal', () => {
  test('MIME-Typen und Cache-Control', async () => {
    const html = await s.raw('/');
    assert.equal(html.status, 200);
    assert.match(html.headers['content-type'], /^text\/html/);
    assert.equal(html.headers['cache-control'], 'no-cache');
    assert.match((await s.raw('/js/app.js')).headers['content-type'], /^text\/javascript/);
    assert.equal((await s.raw('/logo.svg')).headers['content-type'], 'image/svg+xml');
    assert.equal((await s.raw('/font.woff2')).headers['content-type'], 'font/woff2');
  });

  test('SPA-Fallback auf index.html, fehlende Datei mit Endung → 404', async () => {
    const r = await s.raw('/admin/buecher');
    assert.equal(r.status, 200);
    assert.match(r.text, /Testshop/);
    assert.equal((await s.raw('/js/fehlt.js')).status, 404);
    assert.equal((await s.raw('/uploads/fehlt.png')).status, 404);
  });

  test('Traversal-Versuche liefern nie Dateien außerhalb von public/uploads', async () => {
    const attempts = [
      '/../geheim.txt', '/../../package.json', '/%2e%2e/geheim.txt', '/%2E%2E/%2e%2e/package.json',
      '/..%2fgeheim.txt', '/..%5cgeheim.txt', '/js/..\\..\\geheim.txt', '/%5c..%5cgeheim.txt',
      '/uploads/../../geheim.txt', '/uploads/%2e%2e/%2e%2e/geheim.txt', '/uploads/..%5c..%5cgeheim.txt',
      '/uploads/..%2f..%2fbooks.json', '/%00/geheim.txt', '/C:%5cWindows%5cwin.ini', '/%c0%ae%c0%ae/geheim.txt',
      '/..../geheim.txt',
    ];
    for (const p of attempts) {
      const r = await s.raw(p);
      assert.ok(!r.text.includes('GEHEIM'), p);
      assert.ok(!r.text.includes('"type"'), p);
      assert.ok(!r.text.includes('"isbn"'), p);
      assert.ok([400, 404].includes(r.status) || (r.status === 200 && /Testshop/.test(r.text)), `${p} → ${r.status}`);
    }
    assert.equal((await s.raw('/%2e%2e/geheim.txt')).status, 400);
    assert.equal((await s.raw('/..%5cgeheim.txt')).status, 400);
  });
});
