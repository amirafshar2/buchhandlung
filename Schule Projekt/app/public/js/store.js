// Zustand im Browser: Warenkorb (localStorage), Token (sessionStorage), Rolle (gast | kunde | autor | admin).
// Änderungen werden als Ereignisse gemeldet, damit z. B. der Header-Zähler
// sofort aktualisiert wird.

import { MAX_QTY_PER_BOOK } from './constants.js';

const CART_KEY = 'bda.cart';
const TOKEN_KEY = 'bda.token';
const LAST_ORDER_KEY = 'bda.lastOrder'; // letzte Bestellung für die Bestätigungsseite
const ROLE_KEY = 'bda.role';
const CUSTOMER_KEY = 'bda.kunde';
const AUTHOR_KEY = 'bda.autor';

const bus = new EventTarget();

/** Ereignis abonnieren: 'cart' | 'role' | 'categories' */
export function on(type, fn) {
  bus.addEventListener(type, fn);
  return () => bus.removeEventListener(type, fn);
}

export function emit(type, detail) {
  bus.dispatchEvent(new CustomEvent(type, { detail }));
}

// Speicherzugriffe absichern (privater Modus, gesperrte Cookies …)
function read(storage, key) {
  try { return storage.getItem(key); } catch { return null; }
}
function write(storage, key, value) {
  try {
    if (value == null) storage.removeItem(key);
    else storage.setItem(key, value);
  } catch { /* Speichern nicht möglich – Sitzung läuft trotzdem weiter */ }
}

// ---------------------------------------------------------------------------
// Warenkorb: [{ bookId, qty }]
// ---------------------------------------------------------------------------
function sanitize(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Map();
  for (const it of list) {
    if (!it || typeof it.bookId !== 'string' || !it.bookId) continue;
    const qty = Math.floor(Number(it.qty));
    if (!Number.isFinite(qty) || qty < 1) continue;
    seen.set(it.bookId, Math.min(qty + (seen.get(it.bookId) || 0), MAX_QTY_PER_BOOK));
  }
  return [...seen].map(([bookId, qty]) => ({ bookId, qty }));
}

export const cart = {
  get() {
    try { return sanitize(JSON.parse(read(localStorage, CART_KEY) || '[]')); } catch { return []; }
  },
  set(items) {
    const clean = sanitize(items);
    write(localStorage, CART_KEY, JSON.stringify(clean));
    emit('cart', clean);
  },
  count() {
    return cart.get().reduce((s, it) => s + it.qty, 0);
  },
  qtyOf(bookId) {
    return cart.get().find((it) => it.bookId === bookId)?.qty || 0;
  },
  /**
   * Menge hinzufügen, begrenzt auf den Bestand.
   * @returns {{qty:number, added:number, capped:boolean}}
   */
  add(bookId, qty = 1, stock = Infinity) {
    const items = cart.get();
    const current = items.find((it) => it.bookId === bookId)?.qty || 0;
    const wanted = current + qty;
    // Server nimmt höchstens 99 Exemplare je Buch an – sonst scheitert die Bestellung mit 400
    const limit = Math.min(stock, MAX_QTY_PER_BOOK);
    const next = Math.max(0, Math.min(wanted, limit));
    if (next !== current) cart.setQty(bookId, next);
    return { qty: next, added: next - current, capped: wanted > limit, limit };
  },
  setQty(bookId, qty) {
    const items = cart.get();
    const idx = items.findIndex((it) => it.bookId === bookId);
    qty = Math.min(Math.floor(Number(qty)) || 0, MAX_QTY_PER_BOOK);
    if (qty < 1) {
      if (idx >= 0) items.splice(idx, 1);
    } else if (idx >= 0) {
      items[idx].qty = qty;
    } else {
      items.push({ bookId, qty });
    }
    cart.set(items);
  },
  remove(bookId) {
    cart.set(cart.get().filter((it) => it.bookId !== bookId));
  },
  clear() {
    cart.set([]);
  },
};

// Änderungen aus anderen Tabs übernehmen
window.addEventListener('storage', (e) => {
  if (e.key === CART_KEY) emit('cart', cart.get());
});

// ---------------------------------------------------------------------------
// Anmeldung: ein Token für Kunde ODER Admin
// ---------------------------------------------------------------------------
const ROLES = ['gast', 'kunde', 'autor', 'admin'];
let role = read(sessionStorage, TOKEN_KEY) ? (ROLES.includes(read(sessionStorage, ROLE_KEY)) ? read(sessionStorage, ROLE_KEY) : 'admin') : 'gast';
let customer = null;
try { customer = JSON.parse(read(sessionStorage, CUSTOMER_KEY) || 'null'); } catch { customer = null; }
let author = null;
try { author = JSON.parse(read(sessionStorage, AUTHOR_KEY) || 'null'); } catch { author = null; }

export function getToken() {
  return read(sessionStorage, TOKEN_KEY);
}

export function setToken(token) {
  write(sessionStorage, TOKEN_KEY, token || null);
}

export function getRole() {
  return role;
}

export function setRole(next) {
  const r = ROLES.includes(next) ? next : 'gast';
  write(sessionStorage, ROLE_KEY, r === 'gast' ? null : r);
  if (r !== 'kunde') setCustomer(null);
  if (r !== 'autor') setAuthor(null);
  if (r === role) return;
  role = r;
  emit('role', r);
}

/** Angemeldeter Kunde ({ id, name, email, street, zip, city }) oder null */
export function getCustomer() {
  return role === 'kunde' ? customer : null;
}

export function setCustomer(c) {
  customer = c || null;
  write(sessionStorage, CUSTOMER_KEY, c ? JSON.stringify(c) : null);
  emit('customer', customer);
}

/** Angemeldeter Autor ({ id, name, email, city, website, bio }) oder null */
export function getAuthor() {
  return role === 'autor' ? author : null;
}

export function setAuthor(a) {
  author = a || null;
  write(sessionStorage, AUTHOR_KEY, a ? JSON.stringify(a) : null);
  emit('author', author);
}

/** Nach Anmeldung/Registrierung: Token, Rolle und Kunden- bzw. Autorendaten auf einmal setzen */
export function startSession({ token, role: r, customer: c, author: a }) {
  setToken(token);
  if (r === 'kunde') setCustomer(c);
  if (r === 'autor') setAuthor(a);
  setRole(r);
}

/** Abmelden bzw. abgelaufenes Token verwerfen */
export function clearSession() {
  setToken(null);
  setRole('gast');
}

// ---------------------------------------------------------------------------
// Letzte Bestellung (nur für die Bestätigungsseite)
// ---------------------------------------------------------------------------
export function saveLastOrder(order) {
  write(sessionStorage, LAST_ORDER_KEY, JSON.stringify(order));
}

export function getLastOrder() {
  try { return JSON.parse(read(sessionStorage, LAST_ORDER_KEY) || 'null'); } catch { return null; }
}
