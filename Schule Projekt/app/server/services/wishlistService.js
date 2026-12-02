// Merkliste (Story 20): Bücher für später speichern – dauerhaft im Kundenkonto.
import crypto from 'node:crypto';
import { wishlistRepository, bookRepository } from '../repositories/index.js';
import { badRequest, notFound } from './errors.js';
import { withLock } from './lock.js';

/** Einträge mit den aktuellen Buchdaten, zuletzt gemerkt zuerst. Gelöschte Bücher fallen weg. */
export async function listWishlist(customerId) {
  const entries = await wishlistRepository.findAll({ customerId });
  entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const out = [];
  for (const e of entries) {
    const book = await bookRepository.findById(e.bookId);
    if (book) out.push({ bookId: e.bookId, addedAt: e.createdAt, book });
  }
  return out;
}

export async function addToWishlist(customerId, bookId) {
  if (typeof bookId !== 'string' || !bookId.trim()) throw badRequest('Welches Buch soll gemerkt werden?', { bookId: 'Pflichtfeld.' });
  if (!(await bookRepository.findById(bookId))) throw notFound('Buch nicht gefunden.');
  return withLock(`wishlist:${customerId}`, async () => {
    const [existing] = await wishlistRepository.findAll({ customerId, bookId });
    if (existing) return { created: false, entry: existing };
    const entry = await wishlistRepository.create({
      id: 'm_' + crypto.randomBytes(4).toString('hex'), customerId, bookId, createdAt: new Date().toISOString(),
    });
    return { created: true, entry };
  });
}

export async function removeFromWishlist(customerId, bookId) {
  const [existing] = await wishlistRepository.findAll({ customerId, bookId });
  if (!existing) throw notFound('Dieses Buch steht nicht auf Ihrer Merkliste.');
  await wishlistRepository.delete(existing.id);
}

export async function deleteWishlistEntriesOfBook(bookId) {
  for (const e of await wishlistRepository.findAll({ bookId })) await wishlistRepository.delete(e.id);
}
