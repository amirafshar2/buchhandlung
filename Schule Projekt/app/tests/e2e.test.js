// Ende-zu-Ende-Ablauf gegen einen echten Server (Kindprozess, Zufallsport, Temp-Datenordner)
// plus Prüfung, dass alle von index.html und den JS-Modulen referenzierten Dateien ausgeliefert
// werden – mit exakter Groß/Klein-Schreibung (Windows/macOS verzeihen sie, Linux nicht).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { APP_DIR, startServer, isbn13, CUSTOMER } from './helpers.js';

const PUBLIC = path.join(APP_DIR, 'public');
const FACH = 'Kunst & Design';
// Echtes 1×1-PNG (Signatur, IHDR, IDAT, IEND mit gültigen CRCs)
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let s;
before(async () => { s = await startServer({ env: { BDA_PUBLIC_DIR: PUBLIC } }); });
after(async () => { await s?.stop(); });

describe('Kompletter Ablauf: Gast bestellt, Admin pflegt', () => {
  const ctx = {};

  test('Gast sucht', async () => {
    const r = await s.api('GET', '/api/books?q=' + encodeURIComponent('Wittgenstein'));
    assert.equal(r.status, 200);
    assert.ok(r.json.total >= 1);
    for (const b of r.json.items) {
      const hay = `${b.title} ${b.author} ${b.description}`.toLowerCase();
      assert.ok(hay.includes('wittgenstein'), b.title);
    }
  });

  test('Gast filtert nach Fach mit & im Namen', async () => {
    const cats = await s.api('GET', '/api/categories');
    const kd = cats.json.find((c) => c.name === FACH);
    assert.ok(kd, 'Fach „Kunst & Design“ fehlt');
    assert.ok(kd.count >= 2);

    // So baut das Frontend die Anfrage (URLSearchParams kodiert & als %26)
    const qs = new URLSearchParams({ category: FACH, inStock: '1', pageSize: '100' }).toString();
    assert.match(qs, /Kunst\+%26\+Design/);
    const r = await s.api('GET', `/api/books?${qs}`);
    assert.equal(r.status, 200);
    assert.ok(r.json.items.length >= 2);
    for (const b of r.json.items) {
      assert.equal(b.category, FACH);
      assert.ok(b.stock > 0);
    }
    ctx.kdCount = kd.count;

    // Gegenprobe: unkodiertes & zerreißt den Parameter → kein Treffer im Fach
    const broken = await s.api('GET', `/api/books?category=Kunst & Design`.replace(/ /g, '%20'));
    assert.notEqual(broken.json.total, r.json.total);

    // Zwei verschiedene lieferbare Bücher; eines davon zweimal, wenn möglich
    const [a, b] = r.json.items;
    ctx.books = [a, b];
    ctx.qty = { [a.id]: a.stock >= 2 ? 2 : 1, [b.id]: 1 };
  });

  test('Gast bestellt 2 Bücher → Bestand sinkt, Preise vom Server', async () => {
    const [a, b] = ctx.books;
    const items = [
      { bookId: a.id, qty: ctx.qty[a.id], priceCents: 1 }, // manipulierter Preis wird ignoriert
      { bookId: b.id, qty: ctx.qty[b.id] },
    ];
    const r = await s.api('POST', '/api/orders', { items, customer: CUSTOMER, shipping: 'standard', payment: 'vorkasse' });
    assert.equal(r.status, 201, r.text);
    const o = r.json;
    assert.match(o.number, /^BDA-\d{4}-\d{5}$/);
    assert.equal(o.status, 'eingegangen');
    assert.equal(o.items.length, 2);
    const subtotal = a.priceCents * ctx.qty[a.id] + b.priceCents * ctx.qty[b.id];
    assert.equal(o.subtotalCents, subtotal);
    assert.equal(o.shippingCents, subtotal >= 5000 ? 0 : 390);
    assert.equal(o.totalCents, o.subtotalCents + o.shippingCents);
    ctx.order = o;

    for (const book of [a, b]) {
      const now = await s.api('GET', `/api/books/${encodeURIComponent(book.id)}`);
      assert.equal(now.json.stock, book.stock - ctx.qty[book.id], book.title);
    }
  });

  test('Gast darf keine Bestellungen sehen', async () => {
    assert.equal((await s.api('GET', '/api/orders')).status, 401);
    assert.equal((await s.api('GET', '/api/orders', undefined, { headers: { Authorization: 'Bearer falsch' } })).status, 401);
  });

  test('Admin loggt ein und sieht die Bestellung', async () => {
    const bad = await s.api('POST', '/api/auth/login', { password: 'falsch' });
    assert.equal(bad.status, 401);
    const me = await s.api('GET', '/api/auth/me', undefined, { admin: true });
    assert.equal(me.json.role, 'admin');
    const list = await s.api('GET', '/api/orders', undefined, { admin: true });
    assert.equal(list.status, 200);
    assert.equal(list.json[0].number, ctx.order.number);
    assert.deepEqual(list.json[0].customer, CUSTOMER);
    const stats = await s.api('GET', '/api/stats', undefined, { admin: true });
    assert.equal(stats.json.orders, 1);
    assert.equal(stats.json.revenueCents, ctx.order.totalCents);
  });

  test('Admin lädt ein Cover hoch (echtes PNG als dataUrl)', async () => {
    const r = await s.api('POST', '/api/uploads', { filename: 'Mein Cover äöü.png', dataUrl: `data:image/png;base64,${PNG_1PX}` }, { admin: true });
    assert.equal(r.status, 201, r.text);
    assert.match(r.json.url, /^\/uploads\/[A-Za-z0-9_-]+\.png$/);
    ctx.cover = r.json.url;
    const img = await fetch(s.base + ctx.cover);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), Buffer.from(PNG_1PX, 'base64'));
  });

  test('Admin legt Buch mit Cover an', async () => {
    const r = await s.api('POST', '/api/books', {
      title: 'Typografie <b>&</b> „Raster“',
      author: 'Testautorin',
      category: FACH,
      isbn: isbn13('978300000077'),
      priceCents: 2490,
      description: '<script>alert(1)</script>',
      stock: 3,
      cover: ctx.cover,
    }, { admin: true });
    assert.equal(r.status, 201, r.text);
    assert.match(r.json.id, /^b_[0-9a-f]{8}$/);
    assert.equal(r.json.cover, ctx.cover);
    assert.equal(r.json.title, 'Typografie <b>&</b> „Raster“'); // Rohtext; escapen ist Sache des Frontends
    ctx.newBook = r.json;

    const cats = await s.api('GET', '/api/categories');
    assert.equal(cats.json.find((c) => c.name === FACH).count, ctx.kdCount + 1);
    const inFach = await s.api('GET', `/api/books?${new URLSearchParams({ category: FACH, pageSize: '100' })}`);
    assert.ok(inFach.json.items.some((b) => b.id === ctx.newBook.id));
  });

  test('Admin bearbeitet das Buch (Teilaktualisierung)', async () => {
    const r = await s.api('PUT', `/api/books/${ctx.newBook.id}`, { priceCents: 1990, stock: 0 }, { admin: true });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.priceCents, 1990);
    assert.equal(r.json.stock, 0);
    assert.equal(r.json.title, ctx.newBook.title);
    assert.equal(r.json.cover, ctx.cover);
    // Ausverkauft → Bestellung mit 409 und Angabe des Buchs
    const o = await s.api('POST', '/api/orders', { items: [{ bookId: ctx.newBook.id, qty: 1 }], customer: CUSTOMER, shipping: 'express', payment: 'rechnung' });
    assert.equal(o.status, 409);
    assert.equal(o.json.bookId, ctx.newBook.id);
    assert.equal(o.json.available, 0);
  });

  test('Gast darf nicht bearbeiten/löschen/hochladen', async () => {
    assert.equal((await s.api('PUT', `/api/books/${ctx.newBook.id}`, { stock: 9 })).status, 401);
    assert.equal((await s.api('DELETE', `/api/books/${ctx.newBook.id}`)).status, 401);
    assert.equal((await s.api('POST', '/api/uploads', { dataUrl: `data:image/png;base64,${PNG_1PX}` })).status, 401);
  });

  test('Admin löscht das Buch; Cover-URL bleibt abrufbar; Bestellung unverändert', async () => {
    const d = await s.api('DELETE', `/api/books/${ctx.newBook.id}`, undefined, { admin: true });
    assert.equal(d.status, 204);
    assert.equal((await s.api('GET', `/api/books/${ctx.newBook.id}`)).status, 404);
    assert.equal((await s.api('DELETE', `/api/books/${ctx.newBook.id}`, undefined, { admin: true })).status, 404);
    const img = await fetch(s.base + ctx.cover);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    const list = await s.api('GET', '/api/orders', undefined, { admin: true });
    assert.equal(list.json.length, 1);
  });

  test('Storno bucht den Bestand zurück; Abmelden macht das Token ungültig', async () => {
    const [a] = ctx.books;
    const p = await s.api('PATCH', `/api/orders/${ctx.order.id}`, { status: 'storniert' }, { admin: true });
    assert.equal(p.status, 200);
    assert.equal((await s.api('GET', `/api/books/${a.id}`)).json.stock, a.stock);
    const out = await s.api('POST', '/api/auth/logout', undefined, { admin: true });
    assert.equal(out.status, 204);
    // helpers.js merkt sich das (jetzt ungültige) Token
    assert.equal((await s.api('GET', '/api/orders', undefined, { admin: true })).status, 401);
  });
});

// ---------------------------------------------------------------------------
// Statische Auslieferung aller referenzierten Frontend-Dateien
// ---------------------------------------------------------------------------

/** Relative Verweise aus HTML (href/src), ohne externe URLs, Anker, data:, mailto: */
function htmlRefs(text) {
  const refs = [];
  for (const m of text.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) refs.push(m[1]);
  return refs.filter((r) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(r));
}

/** Modul-Spezifizierer: import … from '…', import '…', export … from '…', import('…') */
function jsRefs(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const refs = [];
  const patterns = [
    /\bimport\s+(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']/g,
    /\bexport\s+(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of patterns) for (const m of code.matchAll(re)) refs.push(m[1]);
  return refs;
}

/** CSS: @import und url(…) */
function cssRefs(text) {
  const refs = [];
  for (const m of text.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g)) refs.push(m[1]);
  for (const m of text.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/g)) refs.push(m[1]);
  return refs.filter((r) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(r));
}

/** Prüft, ob jeder Pfadteil exakt so (Groß/Klein!) im Dateisystem existiert. */
async function exactCaseProblem(urlPath) {
  let dir = PUBLIC;
  for (const seg of urlPath.split('/').filter(Boolean)) {
    const name = decodeURIComponent(seg);
    const entries = await fs.readdir(dir);
    if (!entries.includes(name)) {
      const alt = entries.find((e) => e.toLowerCase() === name.toLowerCase());
      return alt ? `„${name}“ heißt auf der Platte „${alt}“ (${urlPath})` : `„${name}“ fehlt (${urlPath})`;
    }
    dir = path.join(dir, name);
  }
  return null;
}

describe('Statische Dateien: alle Verweise liefern 200, exakte Schreibweise', () => {
  test('index.html, CSS, JS-Module (rekursiv) und Assets', async () => {
    const seen = new Map(); // URL-Pfad → Herkunft
    const queue = [];
    const add = (ref, fromUrl, origin) => {
      const clean = ref.split('#')[0].split('?')[0];
      if (!clean) return;
      const p = new URL(clean, `http://x${fromUrl}`).pathname;
      if (!seen.has(p)) { seen.set(p, origin); queue.push(p); }
    };

    const index = await fetch(s.base + '/');
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /^text\/html/);
    const indexText = await index.text();
    for (const r of htmlRefs(indexText)) add(r, '/index.html', 'index.html');
    assert.ok(seen.has('/js/app.js'), 'index.html muss js/app.js laden');

    const problems = [];
    while (queue.length) {
      const p = queue.shift();
      const res = await fetch(s.base + p);
      const body = await res.text();
      if (res.status !== 200) { problems.push(`${p} → ${res.status} (verwiesen aus ${seen.get(p)})`); continue; }
      const caseProblem = await exactCaseProblem(p);
      if (caseProblem) problems.push(`${caseProblem} (verwiesen aus ${seen.get(p)})`);
      const type = res.headers.get('content-type') || '';
      if (p.endsWith('.js')) {
        if (!/^text\/javascript/.test(type)) problems.push(`${p}: falscher Content-Type ${type}`);
        for (const r of jsRefs(body)) {
          if (!/^\.{1,2}\//.test(r) && !r.startsWith('/')) { problems.push(`${p}: nackter Import „${r}“ (im Browser ohne Bundler ungültig)`); continue; }
          add(r, p, p);
        }
      } else if (p.endsWith('.css')) {
        if (!/^text\/css/.test(type)) problems.push(`${p}: falscher Content-Type ${type}`);
        for (const r of cssRefs(body)) add(r, p, p);
      }
    }
    assert.deepEqual(problems, []);

    // Jede JS-Datei unter public/js sollte erreichbar sein (sonst toter Code oder vergessener Import)
    const jsFiles = [];
    const walk = async (dir, prefix) => {
      for (const e of await fs.readdir(dir, { withFileTypes: true })) {
        if (e.isDirectory()) await walk(path.join(dir, e.name), `${prefix}${e.name}/`);
        else if (e.name.endsWith('.js')) jsFiles.push(`${prefix}${e.name}`);
      }
    };
    await walk(path.join(PUBLIC, 'js'), '/js/');
    const unreached = jsFiles.filter((f) => !seen.has(f));
    assert.deepEqual(unreached, [], 'JS-Dateien, die nirgends importiert werden');
    assert.ok(seen.size >= 20, `nur ${seen.size} Dateien gefunden – Regex kaputt?`);
  });

  test('Falsche Groß/Klein-Schreibung wird von der Prüfung erkannt', async () => {
    assert.match(await exactCaseProblem('/js/App.js'), /heißt auf der Platte „app\.js“/);
    assert.equal(await exactCaseProblem('/js/views/admin/book-form.js'), null);
  });

  test('Import-Regex erkennt alle Formen', () => {
    const refs = jsRefs(`
      import { a } from './a.js';
      import b, { c as d } from "../b.js";
      import * as e from './e.js';
      import './side.js';
      export { f } from './f.js';
      export * from './g.js';
      const h = await import('./h.js');
      // import { x } from './auskommentiert.js';
    `);
    assert.deepEqual(refs.sort(), ['../b.js', './a.js', './e.js', './f.js', './g.js', './h.js', './side.js']);
  });

  test('SPA-Fallback und echte 404 für fehlende Dateien', async () => {
    const spa = await fetch(s.base + '/irgendeine/seite');
    assert.equal(spa.status, 200);
    assert.match(spa.headers.get('content-type'), /^text\/html/);
    assert.equal((await fetch(s.base + '/js/fehlt.js')).status, 404);
  });
});

describe('Versteckte Dateien werden nicht ausgeliefert', () => {
  let t;
  before(async () => { t = await startServer(); });
  after(async () => { await t?.stop(); });

  test('.env/.DS_Store in public und uploads → 404', async () => {
    await fs.writeFile(path.join(t.publicDir, '.env'), 'GEHEIM=1');
    await fs.mkdir(path.join(t.publicDir, '.git'), { recursive: true });
    await fs.writeFile(path.join(t.publicDir, '.git', 'config'), 'GEHEIM');
    await fs.writeFile(path.join(t.dataDir, 'uploads', '.DS_Store'), 'GEHEIM');
    for (const p of ['/.env', '/.git/config', '/%2eenv', '/uploads/.DS_Store']) {
      const r = await t.raw(p);
      assert.equal(r.status, 404, p);
      assert.ok(!r.text.includes('GEHEIM'), p);
    }
    assert.equal((await t.raw('/logo.svg')).status, 200);
  });
});
