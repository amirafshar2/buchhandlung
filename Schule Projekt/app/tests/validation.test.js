import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isValidIsbn, validateBook, validateOrderInput, shippingCostCents } from '../server/services/validation.js';
import { normalizeForSearch } from '../server/services/bookService.js';
import { APP_DIR, isbn13 } from './helpers.js';

test('ISBN-13: gültige Prüfziffer mit und ohne Bindestriche', () => {
  assert.equal(isValidIsbn('978-3-16-148410-0'), true);
  assert.equal(isValidIsbn('9783161484100'), true);
  assert.equal(isValidIsbn(' 978 3 16 148410 0 '), true);
});

test('ISBN-13: falsche Prüfziffer, falsche Länge, Buchstaben', () => {
  assert.equal(isValidIsbn('978-3-16-148410-1'), false);
  assert.equal(isValidIsbn('978316148410'), false);
  assert.equal(isValidIsbn('97831614841000'), false);
  assert.equal(isValidIsbn('978-3-16-14841A-0'), false);
  assert.equal(isValidIsbn(''), false);
  assert.equal(isValidIsbn(null), false);
});

test('ISBN-10 inklusive X als Prüfziffer', () => {
  assert.equal(isValidIsbn('3-16-148410-X'), true);
  assert.equal(isValidIsbn('0-306-40615-2'), true);
  assert.equal(isValidIsbn('0-306-40615-3'), false);
  assert.equal(isValidIsbn('X-306-40615-2'), false); // X nur am Ende
});

test('Seed: 24 Bücher, alle ISBNs gültig, Pflichtfelder vorhanden, Bestände gemischt', () => {
  const books = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'data', 'seed', 'books.json'), 'utf8'));
  const config = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'data', 'config.json'), 'utf8'));
  assert.equal(books.length, 24);
  assert.equal(new Set(books.map((b) => b.id)).size, 24);
  for (const b of books) {
    assert.ok(isValidIsbn(b.isbn), `ISBN von ${b.title}: ${b.isbn}`);
    const { errors } = validateBook(b);
    assert.deepEqual(errors, {}, b.title);
    assert.ok(config.categories.includes(b.category), b.category);
    assert.match(b.id, /^b_[0-9a-f]{8}$/);
    assert.equal(b.cover, '');
  }
  assert.ok(books.some((b) => b.stock === 0));
  assert.ok(books.some((b) => b.stock === 1 || b.stock === 2));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(APP_DIR, 'data', 'seed', 'orders.json'), 'utf8')), []);
  assert.equal(config.adminPassword, 'admin');
});

test('Buchvalidierung: Grenzen und Teilaktualisierung', () => {
  const ok = { title: 'T', author: 'A', category: 'Literatur', isbn: isbn13('978300000000'), priceCents: 100, stock: 1 };
  assert.deepEqual(validateBook(ok).errors, {});
  assert.ok(validateBook({ ...ok, title: '   ' }).errors.title);
  assert.ok(validateBook({ ...ok, title: 'x'.repeat(201) }).errors.title);
  assert.ok(validateBook({ ...ok, priceCents: 1.5 }).errors.priceCents);
  assert.ok(validateBook({ ...ok, priceCents: 10_000_001 }).errors.priceCents);
  assert.ok(validateBook({ ...ok, stock: -1 }).errors.stock);
  assert.ok(validateBook({ ...ok, description: 'x'.repeat(5001) }).errors.description);
  assert.ok(validateBook({ ...ok, cover: 'javascript:alert(1)' }).errors.cover);
  assert.equal(validateBook({ ...ok, title: '  Mit Rand  ' }).value.title, 'Mit Rand');
  const partial = validateBook({ stock: 3 }, { partial: true });
  assert.deepEqual(partial, { value: { stock: 3 }, errors: {} });
});

test('Versandkosten-Regeln', () => {
  assert.equal(shippingCostCents('standard', 4999), 390);
  assert.equal(shippingCostCents('standard', 5000), 0);
  assert.equal(shippingCostCents('standard', 12000), 0);
  assert.equal(shippingCostCents('express', 100), 990);
  assert.equal(shippingCostCents('express', 50000), 990);
});

test('Bestelleingabe: gleiche Bücher werden zusammengefasst, Pflichtfelder geprüft', () => {
  const { value, errors } = validateOrderInput({
    items: [{ bookId: 'b_1', qty: 1 }, { bookId: 'b_1', qty: 2 }],
    customer: { name: 'A', email: 'a@b.de', street: 'S 1', zip: '12345', city: 'X' },
    shipping: 'standard', payment: 'vorkasse',
  });
  assert.deepEqual(errors, {});
  assert.deepEqual(value.items, [{ bookId: 'b_1', qty: 3 }]);
  const bad = validateOrderInput({ items: [], customer: { email: 'kaputt' }, shipping: 'luftpost', payment: 'bar' });
  assert.ok(bad.errors.items && bad.errors['customer.email'] && bad.errors['customer.name'] && bad.errors.shipping && bad.errors.payment);
});

test('Suchnormalisierung: Umlaute, ß, Umschreibungen', () => {
  assert.equal(normalizeForSearch('Gödel'), normalizeForSearch('Goedel'));
  assert.equal(normalizeForSearch('Gödel'), normalizeForSearch('godel'));
  assert.equal(normalizeForSearch('Straße'), normalizeForSearch('STRASSE'));
  assert.equal(normalizeForSearch('Wörterbuch'), normalizeForSearch('woerterbuch'));
});
