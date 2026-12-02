// Frontend-Logik ohne Browser: Geld-Eingaben, Warenkorb-Grenzen, Hash-Router mit Sonderzeichen.
// Die wenigen Browser-Objekte (localStorage, location, document) werden hier minimal nachgebaut.
import { test } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  #m = new Map();
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null; }
  setItem(k, v) { this.#m.set(k, String(v)); }
  removeItem(k) { this.#m.delete(k); }
}
globalThis.window = globalThis.window || { addEventListener() {}, scrollTo() {} };
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
const main = { querySelector: () => null };
globalThis.document = { getElementById: () => main, documentElement: { style: {} } };
globalThis.location = { hash: '' };
globalThis.history = { replaceState() {} };

const { parseEuro, parseEuroNumber, centsToInput } = await import('../public/js/format.js');
const { cart } = await import('../public/js/store.js');
const router = await import('../public/js/router.js');

test('parseEuro: Komma, Tausenderpunkt, keine Gleitkommafehler', () => {
  assert.deepEqual(parseEuro('24,90'), { ok: true, cents: 2490 });
  assert.deepEqual(parseEuro('24.90'), { ok: true, cents: 2490 });
  assert.deepEqual(parseEuro('0,5'), { ok: true, cents: 50 });
  assert.deepEqual(parseEuro('1.234,56 €'), { ok: true, cents: 123456 });
  assert.deepEqual(parseEuro('19,99'), { ok: true, cents: 1999 }); // 19.99*100 wäre 1998.9999…
  assert.equal(parseEuro('').ok, false);
  assert.equal(parseEuro('-5').ok, false);
  assert.equal(parseEuro('1,234').ok, false);
  assert.equal(parseEuro('100000,01').ok, false);
  assert.equal(centsToInput(2490), '24,90');
  assert.deepEqual(parseEuro(centsToInput(123456)), { ok: true, cents: 123456 });
});

test('parseEuroNumber (Preisfilter) liest dieselben Formate wie das Formular', () => {
  assert.equal(parseEuroNumber(''), null);
  assert.equal(parseEuroNumber('12,5'), 12.5);
  assert.equal(parseEuroNumber('1.234,50'), 1234.5);
  assert.ok(Number.isNaN(parseEuroNumber('abc')));
  assert.ok(Number.isNaN(parseEuroNumber('-1')));
});

test('Warenkorb: Menge auf Bestand und Server-Höchstmenge 99 begrenzt', () => {
  cart.clear();
  let r = cart.add('b_1', 5, 3);
  assert.deepEqual([r.qty, r.added, r.capped], [3, 3, true]);
  r = cart.add('b_1', 1, 3);
  assert.equal(r.added, 0);
  r = cart.add('b_0', 1, 0); // Bestand 0
  assert.equal(r.added, 0);
  assert.equal(cart.qtyOf('b_0'), 0);
  r = cart.add('b_viel', 150, 500);
  assert.equal(r.qty, 99);
  assert.equal(r.limit, 99);
  cart.setQty('b_viel', 1000);
  assert.equal(cart.qtyOf('b_viel'), 99);
  cart.setQty('b_viel', 0);
  assert.equal(cart.qtyOf('b_viel'), 0);
  // Manipulierter localStorage wird bereinigt
  localStorage.setItem('bda.cart', JSON.stringify([{ bookId: 'x', qty: 5000 }, { bookId: 'x', qty: 1 }, { bookId: '', qty: 1 }, { qty: 2 }, 'kaputt']));
  assert.deepEqual(cart.get(), [{ bookId: 'x', qty: 99 }]);
  localStorage.setItem('bda.cart', '{kein json');
  assert.deepEqual(cart.get(), []);
});

test('Router: Fach mit & und Umlauten übersteht Hash-URL und Query', async () => {
  const seen = [];
  router.route('/fach/:name', (ctx) => { seen.push({ name: ctx.params.name }); });
  router.route('/suche', (ctx) => { seen.push({ fach: ctx.query.get('fach'), q: ctx.query.get('q') }); });

  for (const name of ['Kunst & Design', 'Bücher/Ärger?#100%']) {
    location.hash = `#/fach/${encodeURIComponent(name)}`; // so baut components.js fachHref
    await router.render();
    assert.deepEqual(seen.pop(), { name });
  }

  const sp = new URLSearchParams({ q: 'Gödel & Escher', fach: 'Kunst & Design' }); // so baut listing.js toPath
  location.hash = `#/suche?${sp}`;
  await router.render();
  assert.deepEqual(seen.pop(), { fach: 'Kunst & Design', q: 'Gödel & Escher' });

  // Kaputte %-Kodierung führt nicht zum Absturz
  location.hash = '#/fach/%E0%A4%A';
  await router.render();
  assert.deepEqual(seen.pop(), { name: '%E0%A4%A' });
});
