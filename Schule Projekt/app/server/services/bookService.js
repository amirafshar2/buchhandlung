// Fachlogik rund um Bücher: Suche, Filter, Sortierung, Kategorien, CRUD.
import crypto from 'node:crypto';
import { bookRepository } from '../repositories/index.js';
import { CATEGORIES } from '../config.js';
import { validateBook, normalizeIsbn } from './validation.js';
import { badRequest, notFound } from './errors.js';
import { withLock, STOCK_LOCK } from './lock.js';
import { ratingsByBook, deleteReviewsOfBook } from './reviewService.js';
import { deleteWishlistEntriesOfBook } from './wishlistService.js';

const NO_RATING = Object.freeze({ average: 0, count: 0 });

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

/**
 * Normalisiert Text für die Suche: Kleinschreibung, ß→ss, Akzente weg und
 * Umlaut-Umschreibungen (ae/oe/ue) gleichgesetzt. So finden „Gödel“, „Goedel“ und „Godel“
 * dasselbe Buch. Wird auf Suchbegriff UND Buchtext angewendet.
 */
export function normalizeForSearch(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u');
}

function parseEuroToCents(v) {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const n = Number(String(v).trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

function scoreBook(book, terms) {
  const title = normalizeForSearch(book.title);
  const author = normalizeForSearch(book.author);
  const desc = normalizeForSearch(book.description);
  const isbn = normalizeIsbn(book.isbn).toLowerCase();
  let score = 0;
  for (const t of terms) {
    const tIsbn = t.replace(/[\s-]/g, '');
    let s = 0;
    if (title.includes(t)) s += title.startsWith(t) ? 12 : 8;
    if (author.includes(t)) s += 5;
    if (tIsbn.length >= 3 && /^[\dx]+$/.test(tIsbn) && isbn.includes(tIsbn)) s += 6;
    if (desc.includes(t)) s += 1;
    if (s === 0) return 0; // alle Suchwörter müssen vorkommen (UND-Verknüpfung)
    score += s;
  }
  return score;
}

/**
 * Liste mit Suche/Filter/Sortierung/Seiten. Heute im Speicher; mit einer DB würden
 * q/category/Preis/inStock zu WHERE, sort zu ORDER BY und page zu LIMIT/OFFSET.
 */
export async function listBooks(query = {}) {
  const all = await bookRepository.findAll();
  const q = String(query.q ?? '').trim().slice(0, 200);
  const terms = normalizeForSearch(q).split(/\s+/).filter(Boolean);
  const category = String(query.category ?? '').trim();
  const minCents = parseEuroToCents(query.minPrice);
  const maxCents = parseEuroToCents(query.maxPrice);
  const inStock = ['1', 'true', 'ja'].includes(String(query.inStock ?? '').toLowerCase());

  let rows = all.map((b) => ({ b, score: terms.length ? scoreBook(b, terms) : 0 }));
  if (terms.length) rows = rows.filter((r) => r.score > 0);
  if (category) rows = rows.filter((r) => collator.compare(r.b.category, category) === 0);
  if (minCents !== null) rows = rows.filter((r) => r.b.priceCents >= minCents);
  if (maxCents !== null) rows = rows.filter((r) => r.b.priceCents <= maxCents);
  if (inStock) rows = rows.filter((r) => r.b.stock > 0);

  const byTitle = (a, b) => collator.compare(a.b.title, b.b.title);
  const sort = String(query.sort || 'relevance');
  const sorters = {
    'price-asc': (a, b) => a.b.priceCents - b.b.priceCents || byTitle(a, b),
    'price-desc': (a, b) => b.b.priceCents - a.b.priceCents || byTitle(a, b),
    title: byTitle,
    newest: (a, b) => String(b.b.createdAt).localeCompare(String(a.b.createdAt)) || byTitle(a, b),
    // Ohne Suchbegriff: Relevanz = alphabetisch nach Titel
    relevance: (a, b) => b.score - a.score || byTitle(a, b),
  };
  rows.sort(sorters[sort] || sorters.relevance);

  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize, 10) || 24));
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const total = rows.length;
  // Durchschnittsbewertung je Buch mitliefern (Story 19)
  const ratings = await ratingsByBook();
  const items = rows.slice((page - 1) * pageSize, page * pageSize)
    .map((r) => ({ ...r.b, rating: ratings.get(r.b.id) || NO_RATING }));
  return { items, total, page, pageSize };
}

export async function getBook(id) {
  const book = await bookRepository.findById(id);
  if (!book) throw notFound('Buch nicht gefunden.');
  const ratings = await ratingsByBook();
  return { ...book, rating: ratings.get(book.id) || NO_RATING };
}

/** Alle Fächer (aus config + aus Büchern) mit Anzahl, alphabetisch. */
export async function listCategories() {
  const books = await bookRepository.findAll();
  const counts = new Map();
  for (const name of CATEGORIES) counts.set(name, 0);
  for (const b of books) {
    // Gleiche Schreibweise wie in config bevorzugen (Groß/Klein egal)
    const known = [...counts.keys()].find((k) => collator.compare(k, b.category) === 0);
    const key = known ?? b.category;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => collator.compare(a.name, b.name));
}

function newBookId() {
  return 'b_' + crypto.randomBytes(4).toString('hex');
}

export async function createBook(input) {
  const { value, errors } = validateBook(input);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const now = new Date().toISOString();
  let id = newBookId();
  while (await bookRepository.findById(id)) id = newBookId();
  return bookRepository.create({ id, ...value, createdAt: now, updatedAt: now });
}

export async function updateBook(id, input) {
  const { value, errors } = validateBook(input, { partial: true });
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  // Unter der Bestands-Sperre, damit eine Bestandsänderung nicht mitten in eine Bestellung fällt.
  const updated = await withLock(STOCK_LOCK, () =>
    bookRepository.update(id, { ...value, updatedAt: new Date().toISOString() }));
  if (!updated) throw notFound('Buch nicht gefunden.');
  return updated;
}

export async function deleteBook(id) {
  if (!(await bookRepository.findById(id))) throw notFound('Buch nicht gefunden.');
  // Bewertungen und Merklisten-Einträge zuerst entfernen (in MySQL erledigt das auch ON DELETE CASCADE)
  await deleteReviewsOfBook(id);
  await deleteWishlistEntriesOfBook(id);
  const ok = await withLock(STOCK_LOCK, () => bookRepository.delete(id));
  if (!ok) throw notFound('Buch nicht gefunden.');
}
