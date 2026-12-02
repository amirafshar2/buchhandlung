import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, isbn13, order } from './helpers.js';

let s;
before(async () => { s = await startServer(); });
after(async () => { await s?.stop(); });

let isbnCounter = 100;
async function makeBook(priceCents, stock, title = 'Testbuch') {
  const r = await s.api('POST', '/api/books', {
    title, author: 'Prüfer', category: 'Literatur', isbn: isbn13('978300000' + String(isbnCounter++).padStart(3, '0')),
    priceCents, stock,
  }, { admin: true });
  assert.equal(r.status, 201, r.text);
  return r.json;
}
const stockOf = async (id) => (await s.api('GET', '/api/books/' + id)).json.stock;

test('Bestellung nutzt Serverpreise, ignoriert Client-Preise, zieht Bestand ab', async () => {
  const b = await makeBook(1234, 5, 'Preisprobe');
  const r = await s.api('POST', '/api/orders', order(
    [{ bookId: b.id, qty: 2, priceCents: 1, title: 'Gefälscht' }],
    { subtotalCents: 2, shippingCents: 0, totalCents: 2 },
  ));
  assert.equal(r.status, 201, r.text);
  const o = r.json;
  assert.match(o.id, /^o_[0-9a-f]{8}$/);
  assert.match(o.number, new RegExp(`^BDA-${new Date().getFullYear()}-\\d{5}$`));
  assert.equal(o.status, 'eingegangen');
  assert.deepEqual(o.items, [{ bookId: b.id, title: 'Preisprobe', author: 'Prüfer', priceCents: 1234, qty: 2 }]);
  assert.equal(o.subtotalCents, 2468);
  assert.equal(o.shippingCents, 390);
  assert.equal(o.totalCents, 2858);
  assert.equal(o.customer.email, 'erika@example.de');
  assert.equal(await stockOf(b.id), 3);
});

test('Bestellnummern laufen hoch', async () => {
  const b = await makeBook(500, 10);
  const a = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))).json.number;
  const c = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))).json.number;
  assert.equal(Number(c.slice(-5)), Number(a.slice(-5)) + 1);
});

test('Versandkosten: standard < 50 €, standard ab 50 € gratis, express immer 9,90 €', async () => {
  const b = await makeBook(2500, 20);
  const small = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))).json;
  assert.equal(small.shippingCents, 390);
  assert.equal(small.totalCents, 2890);
  const exact = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 2 }]))).json;
  assert.equal(exact.subtotalCents, 5000);
  assert.equal(exact.shippingCents, 0);
  const express = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 4 }], { shipping: 'express' }))).json;
  assert.equal(express.shippingCents, 990);
  assert.equal(express.totalCents, 10990);
});

test('409 bei Überbuchung mit Buchtitel, Bestand bleibt unverändert', async () => {
  const a = await makeBook(1000, 5, 'Genug da');
  const b = await makeBook(1000, 1, 'Fast weg');
  const r = await s.api('POST', '/api/orders', order([{ bookId: a.id, qty: 1 }, { bookId: b.id, qty: 2 }]));
  assert.equal(r.status, 409);
  assert.match(r.json.error, /Fast weg/);
  assert.equal(r.json.bookId, b.id);
  assert.equal(r.json.available, 1);
  assert.equal(await stockOf(a.id), 5); // nichts abgezogen
  assert.equal(await stockOf(b.id), 1);
  // gleiche bookId in zwei Positionen wird zusammengezählt
  const dup = await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }, { bookId: b.id, qty: 1 }]));
  assert.equal(dup.status, 409);
  // ausverkauft
  const zero = await makeBook(1000, 0, 'Vergriffen');
  const z = await s.api('POST', '/api/orders', order([{ bookId: zero.id, qty: 1 }]));
  assert.equal(z.status, 409);
  assert.match(z.json.error, /ausverkauft/);
});

test('ungültige Bestellungen → 400 mit fields', async () => {
  const b = await makeBook(1000, 5);
  const empty = await s.api('POST', '/api/orders', order([]));
  assert.equal(empty.status, 400);
  assert.ok(empty.json.fields.items);
  const badQty = await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 0 }]));
  assert.equal(badQty.status, 400);
  const unknown = await s.api('POST', '/api/orders', order([{ bookId: 'b_nichtda', qty: 1 }]));
  assert.equal(unknown.status, 400);
  const badCustomer = await s.api('POST', '/api/orders', { items: [{ bookId: b.id, qty: 1 }], customer: { name: 'X', email: 'x' }, shipping: 'standard', payment: 'rechnung' });
  assert.equal(badCustomer.status, 400);
  // Die E-Mail kommt aus dem Kundenkonto – fehlen dürfen nur Adressfelder
  assert.ok(!badCustomer.json.fields['customer.email']);
  assert.ok(badCustomer.json.fields['customer.street']);
  assert.ok(badCustomer.json.fields['customer.city']);
  const badPayment = await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }], { payment: 'bitcoin' }));
  assert.equal(badPayment.status, 400);
  assert.equal(await stockOf(b.id), 5);
});

test('Storno gibt Bestand zurück (genau einmal), danach kein Statuswechsel mehr', async () => {
  const b = await makeBook(1500, 4);
  const o = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 3 }]))).json;
  assert.equal(await stockOf(b.id), 1);
  const inBearb = await s.api('PATCH', '/api/orders/' + o.id, { status: 'in Bearbeitung' }, { admin: true });
  assert.equal(inBearb.status, 200);
  assert.equal(inBearb.json.status, 'in Bearbeitung');
  assert.equal(await stockOf(b.id), 1);
  const storno = await s.api('PATCH', '/api/orders/' + o.id, { status: 'storniert' }, { admin: true });
  assert.equal(storno.status, 200);
  assert.equal(storno.json.status, 'storniert');
  assert.equal(await stockOf(b.id), 4);
  const again = await s.api('PATCH', '/api/orders/' + o.id, { status: 'storniert' }, { admin: true });
  assert.equal(again.status, 200);
  assert.equal(await stockOf(b.id), 4);
  const revive = await s.api('PATCH', '/api/orders/' + o.id, { status: 'versendet' }, { admin: true });
  assert.equal(revive.status, 409);
  const bad = await s.api('PATCH', '/api/orders/' + o.id, { status: 'verloren' }, { admin: true });
  assert.equal(bad.status, 400);
  assert.equal((await s.api('PATCH', '/api/orders/o_nichtda', { status: 'versendet' }, { admin: true })).status, 404);
});

test('parallele Bestellungen auf Restbestand 1 → genau eine gelingt', async () => {
  const b = await makeBook(990, 1, 'Unikat');
  const results = await Promise.all(Array.from({ length: 12 }, () =>
    s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))));
  const codes = results.map((r) => r.status).sort();
  assert.equal(codes.filter((c) => c === 201).length, 1, codes.join(','));
  assert.equal(codes.filter((c) => c === 409).length, 11, codes.join(','));
  assert.equal(await stockOf(b.id), 0);
});

test('parallele Bestellungen auf Restbestand 5 → Bestand exakt 0, keine doppelten Nummern', async () => {
  const b = await makeBook(990, 5, 'Kleinauflage');
  const results = await Promise.all(Array.from({ length: 10 }, () =>
    s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))));
  const ok = results.filter((r) => r.status === 201);
  assert.equal(ok.length, 5);
  assert.equal(await stockOf(b.id), 0);
  const all = (await s.api('GET', '/api/orders', undefined, { admin: true })).json;
  assert.equal(new Set(all.map((o) => o.number)).size, all.length);
});

test('Bestellliste (Admin) neueste zuerst', async () => {
  const r = await s.api('GET', '/api/orders', undefined, { admin: true });
  assert.equal(r.status, 200);
  const dates = r.json.map((o) => o.createdAt);
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test('Stats: Bücher, Gesamtbestand, Bestellungen, Umsatz ohne Stornos, lowStock ≤ 2', async () => {
  const before = (await s.api('GET', '/api/stats', undefined, { admin: true })).json;
  const books = (await s.api('GET', '/api/books?pageSize=100')).json;
  assert.equal(before.books, books.total);
  assert.equal(before.stockTotal, books.items.reduce((sum, b) => sum + b.stock, 0));
  const orders = (await s.api('GET', '/api/orders', undefined, { admin: true })).json;
  assert.equal(before.orders, orders.length);
  assert.equal(before.revenueCents, orders.filter((o) => o.status !== 'storniert').reduce((sum, o) => sum + o.totalCents, 0));
  assert.ok(before.lowStock.length > 0);
  assert.ok(before.lowStock.every((b) => b.stock <= 2));
  assert.equal(before.lowStock.length, books.items.filter((b) => b.stock <= 2).length);

  const b = await makeBook(10000, 10);
  const o = (await s.api('POST', '/api/orders', order([{ bookId: b.id, qty: 1 }]))).json;
  const mid = (await s.api('GET', '/api/stats', undefined, { admin: true })).json;
  assert.equal(mid.revenueCents, before.revenueCents + o.totalCents);
  assert.equal(mid.orders, before.orders + 1);
  await s.api('PATCH', '/api/orders/' + o.id, { status: 'storniert' }, { admin: true });
  const afterStorno = (await s.api('GET', '/api/stats', undefined, { admin: true })).json;
  assert.equal(afterStorno.revenueCents, before.revenueCents);
});
