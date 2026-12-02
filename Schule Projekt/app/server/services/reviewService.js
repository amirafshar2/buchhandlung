// Bewertungen (Story 18) und Rezensionen lesen (Story 19).
import crypto from 'node:crypto';
import { reviewRepository, bookRepository } from '../repositories/index.js';
import { validateReview } from './validation.js';
import { badRequest, notFound } from './errors.js';
import { getCustomer } from './customerService.js';
import { withLock } from './lock.js';

/** Durchschnitt (eine Nachkommastelle) und Anzahl */
export function summarize(reviews) {
  const count = reviews.length;
  const average = count ? Math.round((reviews.reduce((s, r) => s + Number(r.stars), 0) / count) * 10) / 10 : 0;
  return { average, count };
}

/** Bewertungen aller Bücher auf einmal: Map bookId → { average, count } (für Listen). */
export async function ratingsByBook() {
  const groups = new Map();
  for (const r of await reviewRepository.findAll()) {
    if (!groups.has(r.bookId)) groups.set(r.bookId, []);
    groups.get(r.bookId).push(r);
  }
  return new Map([...groups].map(([id, list]) => [id, summarize(list)]));
}

/** Alle Bewertungen eines Buchs, neueste zuerst. own = true bei der eigenen. */
export async function listReviews(bookId, customerId = null) {
  if (!(await bookRepository.findById(bookId))) throw notFound('Buch nicht gefunden.');
  const reviews = await reviewRepository.findAll({ bookId });
  reviews.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return {
    ...summarize(reviews),
    items: reviews.map((r) => ({
      id: r.id, stars: Number(r.stars), comment: r.comment, authorName: r.authorName,
      createdAt: r.createdAt, updatedAt: r.updatedAt, own: !!customerId && r.customerId === customerId,
    })),
  };
}

/** Bewertung speichern – je Kunde und Buch eine; eine zweite überschreibt die erste. */
export async function saveReview(bookId, customerId, input) {
  const { value, errors } = validateReview(input);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  if (!(await bookRepository.findById(bookId))) throw notFound('Buch nicht gefunden.');
  const customer = await getCustomer(customerId);
  const now = new Date().toISOString();
  await withLock(`review:${bookId}:${customerId}`, async () => {
    const [existing] = await reviewRepository.findAll({ bookId, customerId });
    if (existing) {
      await reviewRepository.update(existing.id, { stars: value.stars, comment: value.comment, authorName: customer.name, updatedAt: now });
    } else {
      await reviewRepository.create({
        id: 'r_' + crypto.randomBytes(4).toString('hex'), bookId, customerId,
        authorName: customer.name, stars: value.stars, comment: value.comment, createdAt: now, updatedAt: now,
      });
    }
  });
  return listReviews(bookId, customerId);
}

/** Wird beim Löschen eines Buchs aufgerufen (im JSON-Betrieb gibt es keine Fremdschlüssel). */
export async function deleteReviewsOfBook(bookId) {
  for (const r of await reviewRepository.findAll({ bookId })) await reviewRepository.delete(r.id);
}
