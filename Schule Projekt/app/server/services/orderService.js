// Fachlogik Bestellungen: Bestand prüfen und abziehen, Preise vom Server, Storno, Statistik,
// Bestellbestätigung (Story 16), Bestellhistorie (17) und Sendungsverfolgung (21).
import crypto from 'node:crypto';
import { bookRepository, orderRepository, customerRepository } from '../repositories/index.js';
import { validateOrderInput, shippingCostCents, ORDER_STATUSES } from './validation.js';
import { badRequest, notFound, conflict } from './errors.js';
import { withLock, STOCK_LOCK } from './lock.js';
import { getCustomer } from './customerService.js';
import { sendMail } from './mailService.js';

const STATUS_TEXT = {
  eingegangen: 'Eingegangen',
  'in Bearbeitung': 'In Bearbeitung',
  versendet: 'Versendet',
  zugestellt: 'Zugestellt',
  storniert: 'Storniert',
};
// Zu welchem Status welcher Zeitstempel gehört (für die Sendungsverfolgung)
const STATUS_TIME = { 'in Bearbeitung': 'processingAt', versendet: 'shippedAt', zugestellt: 'deliveredAt', storniert: 'cancelledAt' };

/** Datum + n Werktage (Mo–Fr) als "JJJJ-MM-TT" */
export function addWorkdays(from, n) {
  const d = new Date(from);
  d.setUTCHours(12, 0, 0, 0);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}

/**
 * Voraussichtliches Lieferdatum (Story 21): Standard 4 Werktage, Express 2 Werktage ab Bestellung;
 * ab „versendet“ 2 bzw. 1 Werktag ab Versand.
 */
export function estimateDelivery(shipping, { createdAt, shippedAt } = {}) {
  const express = shipping === 'express';
  if (shippedAt) return addWorkdays(shippedAt, express ? 1 : 2);
  return addWorkdays(createdAt || new Date(), express ? 2 : 4);
}

const euro = (cents) => (cents / 100).toFixed(2).replace('.', ',') + ' €';
const day = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}.${m}.${y}`; };

function newOrderId() {
  return 'o_' + crypto.randomBytes(4).toString('hex');
}

async function nextOrderNumber(year) {
  const prefix = `BDA-${year}-`;
  const orders = await orderRepository.findAll((o) => typeof o.number === 'string' && o.number.startsWith(prefix));
  const max = orders.reduce((m, o) => Math.max(m, parseInt(o.number.slice(prefix.length), 10) || 0), 0);
  return prefix + String(max + 1).padStart(5, '0');
}

/**
 * Legt eine Bestellung an. Alles zwischen Bestandsprüfung und Speichern läuft unter einer
 * Sperre, damit parallele Bestellungen den Bestand nicht überbuchen.
 * DB-Variante: eine Transaktion mit `UPDATE books SET stock = stock - ? WHERE id = ? AND stock >= ?`.
 */
export async function createOrder(input, customerId) {
  const account = await getCustomer(customerId);
  // Die E-Mail-Adresse kommt immer aus dem Kundenkonto (dorthin geht die Bestätigung).
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const withEmail = { ...raw, customer: { ...(raw.customer && typeof raw.customer === 'object' ? raw.customer : {}), email: account.email } };
  const { value, errors } = validateOrderInput(withEmail);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Angaben prüfen.', errors);

  const order = await withLock(STOCK_LOCK, async () => {
    // 1) Bücher laden und Bestand prüfen – Preise/Titel kommen ausschließlich aus dem Repository.
    const lines = [];
    for (const { bookId, qty } of value.items) {
      const book = await bookRepository.findById(bookId);
      if (!book) throw badRequest('Ein Buch im Warenkorb gibt es nicht mehr.', { items: `Unbekanntes Buch: ${bookId}` });
      if (book.stock < qty) {
        const msg = book.stock === 0
          ? `„${book.title}“ ist leider ausverkauft.`
          : `Von „${book.title}“ sind nur noch ${book.stock} Exemplar${book.stock === 1 ? '' : 'e'} verfügbar.`;
        throw conflict(msg, { bookId: book.id, available: book.stock });
      }
      lines.push({ book, qty });
    }

    // 2) Bestand abziehen (bei Schreibfehler bereits abgezogene Positionen zurückbuchen)
    const done = [];
    try {
      for (const { book, qty } of lines) {
        await bookRepository.update(book.id, (cur) => ({ stock: cur.stock - qty, updatedAt: new Date().toISOString() }));
        done.push({ id: book.id, qty });
      }
    } catch (err) {
      for (const d of done) {
        await bookRepository.update(d.id, (cur) => ({ stock: cur.stock + d.qty })).catch(() => {});
      }
      throw err;
    }

    // 3) Bestellung speichern
    const items = lines.map(({ book, qty }) => ({
      bookId: book.id, title: book.title, author: book.author, priceCents: book.priceCents, qty,
    }));
    const subtotalCents = items.reduce((s, it) => s + it.priceCents * it.qty, 0);
    const shippingCents = shippingCostCents(value.shipping, subtotalCents);
    const now = new Date();
    const newOrder = {
      id: newOrderId(),
      number: await nextOrderNumber(now.getFullYear()),
      customerId: account.id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      status: 'eingegangen',
      items,
      customer: value.customer,
      shipping: value.shipping,
      payment: value.payment,
      subtotalCents,
      shippingCents,
      totalCents: subtotalCents + shippingCents,
      estimatedDelivery: estimateDelivery(value.shipping, { createdAt: now }),
      processingAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
    };
    try {
      return await orderRepository.create(newOrder);
    } catch (err) {
      for (const d of done) await bookRepository.update(d.id, (cur) => ({ stock: cur.stock + d.qty })).catch(() => {});
      throw err;
    }
  });

  // Story 13: Adresse auf Wunsch im Konto speichern
  if (raw.saveAddress) {
    const { name, street, zip, city } = order.customer;
    await customerRepository.update(account.id, { name, street, zip, city, updatedAt: new Date().toISOString() });
  }

  // Story 16: Bestätigungs-E-Mail mit Bestellnummer
  const lines = order.items.map((it) => `  ${it.qty} × ${it.title} (${it.author}) – ${euro(it.priceCents * it.qty)}`).join('\n');
  await sendMail({
    to: account.email,
    subject: `Bestellbestätigung ${order.number}`,
    text: `Hallo ${order.customer.name},\n\nvielen Dank für Ihre Bestellung! Ihre Bestellnummer lautet ${order.number}.\n\n${lines}\n\n`
      + `Zwischensumme: ${euro(order.subtotalCents)}\nVersand: ${order.shippingCents ? euro(order.shippingCents) : 'kostenlos'}\nGesamt: ${euro(order.totalCents)}\n\n`
      + `Lieferadresse:\n${order.customer.name}\n${order.customer.street}\n${order.customer.zip} ${order.customer.city}\n\n`
      + `Voraussichtliche Lieferung: ${day(order.estimatedDelivery)}\nDen Status sehen Sie jederzeit unter „Meine Bestellungen“.`,
  });
  return withTracking(order);
}

/**
 * Sendungsverfolgung (Story 21): Schritte mit Zeitpunkt; aktueller Schritt markiert.
 */
export function withTracking(order) {
  const steps = order.status === 'storniert'
    ? [
      { status: 'eingegangen', label: 'Bestellung eingegangen', at: order.createdAt, done: true },
      { status: 'storniert', label: 'Storniert', at: order.cancelledAt || order.updatedAt || null, done: true },
    ]
    : [
      { status: 'eingegangen', label: 'Bestellung eingegangen', at: order.createdAt },
      { status: 'in Bearbeitung', label: 'In Bearbeitung', at: order.processingAt || null },
      { status: 'versendet', label: 'Versendet', at: order.shippedAt || null },
      { status: 'zugestellt', label: 'Zugestellt', at: order.deliveredAt || null },
    ];
  const reached = steps.findIndex((st) => st.status === order.status);
  return {
    ...order,
    statusLabel: STATUS_TEXT[order.status] || order.status,
    tracking: steps.map((st, i) => ({ ...st, done: st.done || i <= reached, current: i === reached })),
  };
}

/** Story 17: alle Bestellungen eines Kunden, neueste zuerst. */
export async function listCustomerOrders(customerId) {
  const orders = await orderRepository.findAll({ customerId });
  return orders.sort(newestFirst).map(withTracking);
}

/** Eine eigene Bestellung über die Bestellnummer (fremde Bestellungen → 404). */
export async function getCustomerOrder(customerId, number) {
  const [order] = await orderRepository.findAll({ number: String(number), customerId });
  if (!order) throw notFound('Diese Bestellung gibt es in Ihrem Konto nicht.');
  return withTracking(order);
}

function newestFirst(a, b) {
  return String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.number).localeCompare(String(a.number));
}

export async function listOrders() {
  const orders = await orderRepository.findAll();
  return orders.sort(newestFirst).map(withTracking);
}

/**
 * Statuswechsel durch den Admin; „storniert“ bucht den Bestand zurück (nur einmal).
 * Der Kunde bekommt eine E-Mail, und die Sendungsverfolgung aktualisiert sich (Story 21).
 */
export async function updateOrderStatus(id, status) {
  if (!ORDER_STATUSES.includes(status)) {
    throw badRequest('Unbekannter Status.', { status: `Erlaubt: ${ORDER_STATUSES.join(', ')}` });
  }
  const result = await withLock(STOCK_LOCK, async () => {
    const order = await orderRepository.findById(id);
    if (!order) throw notFound('Bestellung nicht gefunden.');
    if (order.status === status) return { order, changed: false };
    if (order.status === 'storniert') throw conflict('Eine stornierte Bestellung kann nicht wieder aufgenommen werden.');
    if (order.status === 'zugestellt' && status === 'storniert') throw conflict('Eine zugestellte Bestellung kann nicht mehr storniert werden.');

    if (status === 'storniert') {
      for (const it of order.items) {
        // Gelöschte Bücher werden übersprungen (update liefert dann null).
        await bookRepository.update(it.bookId, (cur) => ({ stock: cur.stock + it.qty, updatedAt: new Date().toISOString() }));
      }
    }
    const now = new Date().toISOString();
    const patch = { status, updatedAt: now };
    if (STATUS_TIME[status]) patch[STATUS_TIME[status]] = now;
    if (status === 'versendet') patch.estimatedDelivery = estimateDelivery(order.shipping, { shippedAt: now });
    if (status === 'zugestellt') patch.estimatedDelivery = now.slice(0, 10);
    return { order: await orderRepository.update(id, patch), changed: true };
  });

  const order = result.order;
  if (result.changed && order.customer?.email) {
    const extra = status === 'versendet' ? `\nVoraussichtliche Lieferung: ${day(order.estimatedDelivery)}`
      : status === 'storniert' ? '\nDie Bestellung wurde storniert. Es wird nichts berechnet.' : '';
    await sendMail({
      to: order.customer.email,
      subject: `Ihre Bestellung ${order.number}: ${STATUS_TEXT[status]}`,
      text: `Hallo ${order.customer.name},\n\nder Status Ihrer Bestellung ${order.number} lautet jetzt: ${STATUS_TEXT[status]}.${extra}\n\nDetails finden Sie unter „Meine Bestellungen“.`,
    });
  }
  return withTracking(order);
}

export async function getStats() {
  const [books, orders] = await Promise.all([bookRepository.findAll(), orderRepository.findAll()]);
  const active = orders.filter((o) => o.status !== 'storniert');
  return {
    books: books.length,
    stockTotal: books.reduce((s, b) => s + (b.stock || 0), 0),
    orders: orders.length,
    revenueCents: active.reduce((s, o) => s + (o.totalCents || 0), 0),
    lowStock: books.filter((b) => b.stock <= 2).sort((a, b) => a.stock - b.stock || a.title.localeCompare(b.title, 'de')),
  };
}
