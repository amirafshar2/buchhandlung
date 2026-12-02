// Schlanker Client für die JSON-API aus ARCHITEKTUR.md.
import { getToken } from './store.js';

/** Fehler mit HTTP-Status, deutschem Text und optionalen Feldfehlern */
export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = data?.fields || null;
    this.data = data;
  }
}

let unauthorizedHandler = null;

/** Wird bei 401 auf geschützten Aufrufen ausgelöst (→ zurück zum Login); erhält (fehler, 'admin' | 'kunde' | 'autor') */
export function onUnauthorized(fn) {
  unauthorizedHandler = fn;
}

const DEFAULT_MESSAGES = {
  400: 'Die Angaben sind unvollständig oder ungültig.',
  401: 'Bitte melden Sie sich an.',
  403: 'Dafür fehlt die Berechtigung.',
  404: 'Nicht gefunden.',
  409: 'Die Aktion ist gerade nicht möglich.',
  413: 'Die Datei ist zu groß (höchstens 5 MB).',
  415: 'Dieses Dateiformat wird nicht unterstützt (JPEG, PNG oder WebP).',
  500: 'Auf dem Server ist ein Fehler aufgetreten. Bitte später erneut versuchen.',
};

/** auth: false | 'admin' | 'kunde' | 'autor' – bei 401 wird die passende Anmeldung angeboten */
async function request(method, path, body, { auth = false } = {}) {
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Der Server ist nicht erreichbar. Läuft er noch?');
  }

  if (res.status === 204) return null;

  let data = null;
  const text = await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }

  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error)
      || DEFAULT_MESSAGES[res.status]
      || `Unerwarteter Fehler (${res.status}).`;
    const err = new ApiError(res.status, message, data);
    if (res.status === 401 && auth && unauthorizedHandler) unauthorizedHandler(err, auth === 'kunde' || auth === 'autor' ? auth : 'admin');
    throw err;
  }
  return data;
}

/** Objekt → Query-String; leere Werte werden weggelassen */
function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    sp.set(k, v === true ? '1' : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

const enc = encodeURIComponent;

// Fächer kurz zwischenspeichern – Header, Startseite und Filter brauchen sie
let categoryCache = null;

export const api = {
  books: (params) => request('GET', `/api/books${qs(params)}`),
  book: (id) => request('GET', `/api/books/${enc(id)}`),

  categories({ fresh = false } = {}) {
    if (fresh || !categoryCache || Date.now() - categoryCache.at > 60_000) {
      const promise = request('GET', '/api/categories').catch((err) => {
        categoryCache = null;
        throw err;
      });
      categoryCache = { at: Date.now(), promise };
    }
    return categoryCache.promise;
  },
  invalidateCategories() {
    categoryCache = null;
  },

  login: (password) => request('POST', '/api/auth/login', { password }),
  switchToAdmin: () => request('POST', '/api/auth/wechseln'),
  logout: () => request('POST', '/api/auth/logout', undefined, { auth: false }),
  me: () => request('GET', '/api/auth/me'),
  info: () => request('GET', '/api/info'),

  // Kundenkonto (Story 1–3, 13, 17)
  register: (data) => request('POST', '/api/kunden/registrieren', data),
  customerLogin: (email, password) => request('POST', '/api/kunden/anmelden', { email, password }),
  forgotPassword: (email) => request('POST', '/api/kunden/passwort-vergessen', { email }),
  resetPassword: (token, password) => request('POST', '/api/kunden/passwort-neu', { token, password }),
  profile: () => request('GET', '/api/kunden/ich', undefined, { auth: 'kunde' }),
  updateProfile: (data) => request('PUT', '/api/kunden/ich', data, { auth: 'kunde' }),
  myOrders: () => request('GET', '/api/kunden/ich/bestellungen', undefined, { auth: 'kunde' }),
  myOrder: (number) => request('GET', `/api/kunden/ich/bestellungen/${enc(number)}`, undefined, { auth: 'kunde' }),

  // Bewertungen (Story 18, 19) und Merkliste (Story 20)
  reviews: (bookId) => request('GET', `/api/books/${enc(bookId)}/bewertungen`),
  saveReview: (bookId, data) => request('POST', `/api/books/${enc(bookId)}/bewertungen`, data, { auth: 'kunde' }),
  wishlist: () => request('GET', '/api/merkliste', undefined, { auth: 'kunde' }),
  addToWishlist: (bookId) => request('POST', '/api/merkliste', { bookId }, { auth: 'kunde' }),
  removeFromWishlist: (bookId) => request('DELETE', `/api/merkliste/${enc(bookId)}`, undefined, { auth: 'kunde' }),

  // Autorenkonto, Vorstellung und Anfragen an den Shop
  authorRegister: (data) => request('POST', '/api/autoren/registrieren', data),
  authorLogin: (email, password) => request('POST', '/api/autoren/anmelden', { email, password }),
  switchToAuthor: () => request('POST', '/api/autoren/wechseln'),
  authorProfile: () => request('GET', '/api/autoren/ich', undefined, { auth: 'autor' }),
  updateAuthorProfile: (data) => request('PUT', '/api/autoren/ich', data, { auth: 'autor' }),
  myRequests: () => request('GET', '/api/autoren/ich/anfragen', undefined, { auth: 'autor' }),
  myRequest: (number) => request('GET', `/api/autoren/ich/anfragen/${enc(number)}`, undefined, { auth: 'autor' }),
  createRequest: (data) => request('POST', '/api/autoren/ich/anfragen', data, { auth: 'autor' }),
  withdrawRequest: (number) => request('POST', `/api/autoren/ich/anfragen/${enc(number)}/zurueckziehen`, undefined, { auth: 'autor' }),
  authors: () => request('GET', '/api/autoren'),
  author: (id) => request('GET', `/api/autoren/${enc(id)}`),
  requests: () => request('GET', '/api/anfragen', undefined, { auth: 'admin' }),
  decideRequest: (id, data) => request('PATCH', `/api/anfragen/${enc(id)}`, data, { auth: 'admin' }),

  // Demo-Postfach (ersetzt den Mailserver)
  mailbox: (email) => request('GET', `/api/postfach${qs({ email })}`),

  createBook: (book) => request('POST', '/api/books', book, { auth: 'admin' }),
  updateBook: (id, patch) => request('PUT', `/api/books/${enc(id)}`, patch, { auth: 'admin' }),
  deleteBook: (id) => request('DELETE', `/api/books/${enc(id)}`, undefined, { auth: 'admin' }),
  upload: (filename, dataUrl) => request('POST', '/api/uploads', { filename, dataUrl }, { auth: 'admin' }),

  createOrder: (order) => request('POST', '/api/orders', order, { auth: 'kunde' }),
  orders: () => request('GET', '/api/orders', undefined, { auth: 'admin' }),
  updateOrder: (id, status) => request('PATCH', `/api/orders/${enc(id)}`, { status }, { auth: 'admin' }),
  stats: () => request('GET', '/api/stats', undefined, { auth: 'admin' }),

  /** Alle Bücher seitenweise laden (pageSize höchstens 100) */
  async allBooks(params = {}) {
    const items = [];
    for (let page = 1; page <= 100; page++) {
      const res = await request('GET', `/api/books${qs({ ...params, page, pageSize: 100 })}`, undefined, { auth: 'admin' });
      items.push(...(res.items || []));
      if (!res.items?.length || items.length >= res.total) break;
    }
    return items;
  },
};
