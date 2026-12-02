// Warenkorb mit aktuellen Buchdaten vom Server abgleichen.
// - Bücher, die es nicht mehr gibt (404) oder die ausverkauft sind, fliegen raus.
// - Mengen werden auf den aktuellen Bestand begrenzt.
import { api } from './api.js';
import { cart } from './store.js';

/**
 * @returns {Promise<{lines: {book:object, qty:number}[], notices: string[]}>}
 */
export async function loadCartLines() {
  const items = cart.get();
  const results = await Promise.all(items.map(async (it) => {
    try {
      return { it, book: await api.book(it.bookId) };
    } catch (err) {
      if (err.status === 404) return { it, book: null };
      throw err;
    }
  }));

  const lines = [];
  const notices = [];
  let missing = 0;
  let changed = false;

  for (const { it, book } of results) {
    if (!book) {
      missing++;
      changed = true;
      continue;
    }
    const stock = Math.max(0, Number(book.stock) || 0);
    if (stock === 0) {
      notices.push(`„${book.title}“ ist inzwischen ausverkauft und wurde aus dem Warenkorb entfernt.`);
      changed = true;
      continue;
    }
    let qty = it.qty;
    if (qty > stock) {
      qty = stock;
      changed = true;
      notices.push(`Von „${book.title}“ sind nur noch ${stock} Exemplar${stock === 1 ? '' : 'e'} verfügbar – die Menge wurde angepasst.`);
    }
    lines.push({ book, qty });
  }

  if (missing) {
    notices.unshift(missing === 1
      ? 'Ein Buch ist nicht mehr im Sortiment und wurde aus dem Warenkorb entfernt.'
      : `${missing} Bücher sind nicht mehr im Sortiment und wurden aus dem Warenkorb entfernt.`);
  }

  if (changed) cart.set(lines.map((l) => ({ bookId: l.book.id, qty: l.qty })));
  return { lines, notices };
}

export function subtotalOf(lines) {
  return lines.reduce((s, l) => s + l.book.priceCents * l.qty, 0);
}
