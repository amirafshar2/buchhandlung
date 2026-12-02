// Reine Prüffunktionen ohne Seiteneffekte (gut testbar, unabhängig von Speicherart).

/** Entfernt Bindestriche und Leerzeichen; Großbuchstabe X am Ende bei ISBN-10. */
export function normalizeIsbn(value) {
  return String(value ?? '').replace(/[\s\-‐‑–]/g, '').toUpperCase();
}

export function isValidIsbn10(digits) {
  if (!/^\d{9}[\dX]$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const v = digits[i] === 'X' ? 10 : Number(digits[i]);
    sum += v * (10 - i);
  }
  return sum % 11 === 0;
}

export function isValidIsbn13(digits) {
  if (!/^\d{13}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

/** ISBN-10 oder ISBN-13 mit gültiger Prüfziffer; Bindestriche/Leerzeichen erlaubt. */
export function isValidIsbn(value) {
  const raw = String(value ?? '').trim();
  if (!/^[\d\sXx\-‐‑–]+$/.test(raw)) return false;
  const d = normalizeIsbn(raw);
  return d.length === 10 ? isValidIsbn10(d) : d.length === 13 ? isValidIsbn13(d) : false;
}

function checkText(out, errors, input, key, label, { required, max }) {
  if (!(key in input)) {
    if (required) errors[key] = `${label} ist ein Pflichtfeld.`;
    return;
  }
  const v = input[key];
  if (v !== null && v !== undefined && typeof v !== 'string' && typeof v !== 'number') {
    errors[key] = `${label} muss Text sein.`;
    return;
  }
  const s = String(v ?? '').trim();
  if (required && !s) errors[key] = `${label} darf nicht leer sein.`;
  else if (s.length > max) errors[key] = `${label} darf höchstens ${max} Zeichen lang sein.`;
  else out[key] = s;
}

function checkInt(out, errors, input, key, label, { required, min, max }) {
  if (!(key in input)) {
    if (required) errors[key] = `${label} ist ein Pflichtfeld.`;
    return;
  }
  const raw = input[key];
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isInteger(n)) errors[key] = `${label} muss eine ganze Zahl sein.`;
  else if (n < min) errors[key] = `${label} darf nicht kleiner als ${min} sein.`;
  else if (max !== undefined && n > max) errors[key] = `${label} darf nicht größer als ${max} sein.`;
  else out[key] = n;
}

/**
 * Prüft Buchdaten. partial=true (PUT/Teilaktualisierung): nur übergebene Felder werden geprüft.
 * Rückgabe: { value, errors } – value enthält nur erlaubte, bereinigte Felder.
 */
export function validateBook(input, { partial = false } = {}) {
  const errors = {};
  const value = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { value, errors: { _: 'Ungültige Buchdaten.' } };
  }
  const req = !partial;
  checkText(value, errors, input, 'title', 'Titel', { required: req, max: 200 });
  checkText(value, errors, input, 'author', 'Autor', { required: req, max: 200 });
  checkText(value, errors, input, 'category', 'Fach', { required: req, max: 200 });
  checkText(value, errors, input, 'description', 'Beschreibung', { required: false, max: 5000 });
  checkInt(value, errors, input, 'priceCents', 'Preis', { required: req, min: 0, max: 10_000_000 });
  checkInt(value, errors, input, 'stock', 'Bestand', { required: req, min: 0 });

  if ('isbn' in input || req) {
    const isbn = String(input.isbn ?? '').trim();
    if (!isbn) errors.isbn = 'ISBN ist ein Pflichtfeld.';
    else if (!isValidIsbn(isbn)) errors.isbn = 'Ungültige ISBN (10 oder 13 Ziffern mit korrekter Prüfziffer).';
    else value.isbn = isbn;
  }

  if ('cover' in input) {
    const c = String(input.cover ?? '').trim();
    // Nur eigene Uploads oder leer – keine fremden URLs/Skript-URLs.
    if (c === '' || /^\/uploads\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(c)) value.cover = c;
    else errors.cover = 'Cover muss leer sein oder auf eine hochgeladene Datei (/uploads/…) zeigen.';
  }
  if (!partial && !('description' in value)) value.description = '';
  if (!partial && !('cover' in value)) value.cover = '';

  return { value, errors };
}

/**
 * E-Mail-Adresse: vor dem @ nur Buchstaben a–z, Ziffern und . _ -
 * (kein Punkt am Anfang/Ende, keine zwei Punkte hintereinander);
 * Domain aus Buchstaben, Ziffern und Bindestrichen, Endung mind. 2 Buchstaben.
 * Sonderzeichen wie % ! # + * sind damit nicht erlaubt.
 */
export const EMAIL_RE = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

export const SHIPPING_OPTIONS = ['standard', 'express'];
export const PAYMENT_OPTIONS = ['rechnung', 'vorkasse', 'paypal-demo'];
// Anfragen von Autoren: Status in fester Reihenfolge
export const REQUEST_STATUSES = ['eingereicht', 'in Prüfung', 'angenommen', 'abgelehnt', 'zurückgezogen'];
export const REQUEST_OPEN = ['eingereicht', 'in Prüfung'];

export const ORDER_STATUSES = ['eingegangen', 'in Bearbeitung', 'versendet', 'zugestellt', 'storniert'];

/** Prüft die Bestelleingabe (ohne Preise – die kommen vom Server). */
export function validateOrderInput(input) {
  const errors = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { value: null, errors: { _: 'Ungültige Bestelldaten.' } };
  }

  // Positionen zusammenfassen (gleiches Buch mehrfach → Mengen addieren)
  const merged = new Map();
  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = 'Der Warenkorb ist leer.';
  } else if (input.items.length > 100) {
    errors.items = 'Zu viele Positionen.';
  } else {
    for (const it of input.items) {
      const bookId = typeof it?.bookId === 'string' ? it.bookId.trim() : '';
      const qty = Number(it?.qty);
      if (!bookId) { errors.items = 'Jede Position braucht eine bookId.'; break; }
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) { errors.items = 'Menge muss eine ganze Zahl zwischen 1 und 99 sein.'; break; }
      merged.set(bookId, (merged.get(bookId) || 0) + qty);
    }
    for (const q of merged.values()) if (q > 99) errors.items = 'Höchstens 99 Exemplare pro Buch.';
  }

  const c = input.customer && typeof input.customer === 'object' ? input.customer : {};
  const customer = {};
  const fieldDefs = [
    ['name', 'Name', 120], ['email', 'E-Mail', 200], ['street', 'Straße und Hausnummer', 200],
    ['zip', 'PLZ', 10], ['city', 'Ort', 120],
  ];
  for (const [key, label, max] of fieldDefs) {
    const v = typeof c[key] === 'string' || typeof c[key] === 'number' ? String(c[key]).trim() : '';
    if (!v) errors[`customer.${key}`] = `${label} ist ein Pflichtfeld.`;
    else if (v.length > max) errors[`customer.${key}`] = `${label} ist zu lang.`;
    else customer[key] = v;
  }
  if (customer.email && !EMAIL_RE.test(customer.email)) errors['customer.email'] = 'Bitte eine gültige E-Mail-Adresse angeben.';
  // PLZ: 4–5 Ziffern (DE/AT/CH)
  if (customer.zip && !/^\d{4,5}$/.test(customer.zip)) errors['customer.zip'] = 'Bitte eine gültige Postleitzahl (4–5 Ziffern) angeben.';

  const shipping = input.shipping ?? 'standard';
  if (!SHIPPING_OPTIONS.includes(shipping)) errors.shipping = 'Unbekannte Versandart.';
  const payment = input.payment;
  if (!PAYMENT_OPTIONS.includes(payment)) errors.payment = 'Bitte eine Zahlungsart wählen.';

  const items = [...merged].map(([bookId, qty]) => ({ bookId, qty }));
  return { value: { items, customer, shipping, payment }, errors };
}

/** Versandkosten laut Vertrag: standard 390 Cent, ab 5000 Cent Warenwert gratis; express immer 990. */
export function shippingCostCents(shipping, subtotalCents) {
  if (shipping === 'express') return 990;
  return subtotalCents >= 5000 ? 0 : 390;
}

// ---------------------------------------------------------------------------
// Kundenkonto, Adresse, Bewertung
// ---------------------------------------------------------------------------
const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Registrierung: Name, E-Mail und Passwort sind Pflicht (Story 1). */
export function validateRegistration(input, minPasswordLength = 8) {
  const errors = {};
  const i = input && typeof input === 'object' ? input : {};
  const name = normalizeName(i.name);
  const email = str(i.email).toLowerCase();
  const password = typeof i.password === 'string' ? i.password : '';
  const nameError = checkPersonName(name);
  if (nameError) errors.name = nameError;
  if (!email) errors.email = 'Bitte eine E-Mail-Adresse angeben.';
  else if (email.length > 200 || !EMAIL_RE.test(email)) errors.email = 'Bitte eine gültige E-Mail-Adresse angeben.';
  const pwError = checkPassword(password, minPasswordLength);
  if (pwError) errors.password = pwError;
  return { value: { name, email, password }, errors };
}

/** Mehrere Leerzeichen zu einem zusammenfassen, Ränder abschneiden */
export const normalizeName = (v) => str(v).replace(/\s+/g, ' ');

// Ein Namensteil: Buchstaben (auch ä, ö, ü, ß, é …), dazwischen höchstens ein Bindestrich oder Apostroph
const NAME_PART_RE = /^\p{L}[\p{L}\p{M}]*(?:['’-]\p{L}[\p{L}\p{M}]*)*$/u;

/**
 * Vor- und Nachname (Bug-Fix Registrierung): mindestens zwei Namensteile,
 * jeder mit mindestens 2 Buchstaben; erlaubt sind nur Buchstaben, Leerzeichen,
 * Bindestrich und Apostroph – keine Ziffern, keine sonstigen Sonderzeichen.
 */
export function checkPersonName(name) {
  const n = normalizeName(name);
  if (!n) return 'Bitte Vor- und Nachnamen angeben.';
  if (n.length > 120) return 'Der Name darf höchstens 120 Zeichen lang sein.';
  const parts = n.split(' ');
  if (!parts.every((p) => NAME_PART_RE.test(p))) {
    return 'Der Name darf nur Buchstaben, Leerzeichen, Bindestrich (-) und Apostroph (\') enthalten.';
  }
  if (parts.length < 2) return 'Bitte Vor- und Nachnamen angeben, z. B. Erika Mustermann.';
  if (parts.some((p) => p.replace(/['’\-\p{M}]/gu, '').length < 2)) return 'Vor- und Nachname müssen jeweils mindestens 2 Buchstaben haben.';
  return null;
}

/**
 * Passwort (Bug-Fix Registrierung): mindestens minLength Zeichen und je mindestens
 * ein Großbuchstabe, ein Kleinbuchstabe, eine Ziffer und ein Sonderzeichen.
 * Gilt für Kunden, Autoren und „Passwort neu setzen“.
 */
export function checkPassword(password, minLength = 8) {
  if (typeof password !== 'string' || !password) return 'Bitte ein Passwort angeben.';
  if (password.length > 200) return 'Das Passwort darf höchstens 200 Zeichen lang sein.';
  const missing = passwordMissing(password, minLength);
  if (missing.length) return `Das Passwort braucht noch: ${missing.join(', ')}.`;
  return null;
}

/** Was dem Passwort noch fehlt – als Liste lesbarer Punkte */
export function passwordMissing(password, minLength = 8) {
  const pw = String(password ?? '');
  const missing = [];
  if (pw.length < minLength) missing.push(`mindestens ${minLength} Zeichen`);
  if (!/\p{Lu}/u.test(pw)) missing.push('einen Großbuchstaben');
  if (!/\p{Ll}/u.test(pw)) missing.push('einen Kleinbuchstaben');
  if (!/\d/.test(pw)) missing.push('eine Ziffer');
  if (!/[^\p{L}\d\s]/u.test(pw)) missing.push('ein Sonderzeichen (z. B. ! ? - _ #)');
  return missing;
}

/**
 * Lieferadresse (Story 13). required=true: alle Felder Pflicht (Bestellung);
 * sonst dürfen Felder leer bleiben (Konto speichern), aber nicht ungültig sein.
 */
export function validateAddress(input, { required = true, withName = true } = {}) {
  const errors = {};
  const value = {};
  const i = input && typeof input === 'object' ? input : {};
  const defs = [
    ...(withName ? [['name', 'Name', 120]] : []),
    ['street', 'Straße und Hausnummer', 200], ['zip', 'PLZ', 10], ['city', 'Ort', 120],
  ];
  for (const [key, label, max] of defs) {
    const v = str(i[key]);
    if (!v && (required || key === 'name')) errors[key] = `${label} ist ein Pflichtfeld.`;
    else if (v.length > max) errors[key] = `${label} ist zu lang.`;
    else value[key] = v;
  }
  if (value.zip && !/^\d{4,5}$/.test(value.zip)) errors.zip = 'Bitte eine gültige Postleitzahl (4–5 Ziffern) angeben.';
  return { value, errors };
}

/** Bewertung (Story 18): 1–5 Sterne, Kommentar freiwillig. */
export function validateReview(input) {
  const errors = {};
  const i = input && typeof input === 'object' ? input : {};
  const stars = Number(i.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) errors.stars = 'Bitte 1 bis 5 Sterne vergeben.';
  const comment = str(i.comment);
  if (comment.length > 2000) errors.comment = 'Der Kommentar darf höchstens 2000 Zeichen lang sein.';
  return { value: { stars, comment }, errors };
}

/** Vorstellung eines Autors: Name, Wohnort, Webseite, Kurzbiografie. */
export function validateAuthorProfile(input) {
  const errors = {};
  const i = input && typeof input === 'object' ? input : {};
  const name = normalizeName(i.name);
  const city = str(i.city);
  const website = str(i.website);
  const bio = str(i.bio);
  const nameError = checkPersonName(name);
  if (nameError) errors.name = nameError;
  if (city.length > 120) errors.city = 'Der Ort ist zu lang.';
  if (website && (website.length > 200 || !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website))) {
    errors.website = 'Bitte eine vollständige Adresse angeben, z. B. https://www.beispiel.de';
  }
  if (bio.length < 30) errors.bio = 'Bitte stellen Sie sich in mindestens 30 Zeichen vor.';
  else if (bio.length > 3000) errors.bio = 'Die Vorstellung darf höchstens 3000 Zeichen lang sein.';
  return { value: { name, city, website, bio }, errors };
}

/** Anfrage eines Autors: Buch, das der Shop ins Sortiment aufnehmen soll. */
export function validateAuthorRequest(input) {
  const errors = {};
  const i = input && typeof input === 'object' ? input : {};
  const value = {
    title: str(i.title), category: str(i.category), isbn: str(i.isbn),
    description: str(i.description), sample: str(i.sample), message: str(i.message),
  };
  if (!value.title) errors.title = 'Bitte den Titel des Buchs angeben.';
  else if (value.title.length > 200) errors.title = 'Der Titel darf höchstens 200 Zeichen lang sein.';
  if (!value.category) errors.category = 'Bitte ein Fach wählen.';
  else if (value.category.length > 200) errors.category = 'Das Fach ist zu lang.';
  if (value.isbn && !isValidIsbn(value.isbn)) errors.isbn = 'Ungültige ISBN (10 oder 13 Ziffern mit korrekter Prüfziffer) – oder leer lassen.';
  if (value.description.length < 30) errors.description = 'Bitte beschreiben Sie das Buch in mindestens 30 Zeichen.';
  else if (value.description.length > 5000) errors.description = 'Die Beschreibung darf höchstens 5000 Zeichen lang sein.';
  if (value.sample.length > 10000) errors.sample = 'Die Leseprobe darf höchstens 10 000 Zeichen lang sein.';
  if (value.message.length > 2000) errors.message = 'Die Nachricht darf höchstens 2000 Zeichen lang sein.';
  const price = Number(i.priceCents);
  if (!Number.isInteger(price) || price < 100 || price > 100_000) errors.priceCents = 'Bitte einen Preis zwischen 1 € und 1000 € angeben.';
  else value.priceCents = price;
  const copies = Number(i.copies);
  if (!Number.isInteger(copies) || copies < 1 || copies > 10_000) errors.copies = 'Bitte 1 bis 10 000 Exemplare angeben.';
  else value.copies = copies;
  return { value, errors };
}
