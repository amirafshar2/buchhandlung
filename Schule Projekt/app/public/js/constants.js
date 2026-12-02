// Gemeinsame Konstanten – müssen mit ARCHITEKTUR.md übereinstimmen.

export const FREE_SHIPPING_FROM_CENTS = 5000;

/** Höchstmenge je Buch und Bestellung – wie im Server (validateOrderInput: 1–99) */
export const MAX_QTY_PER_BOOK = 99;

export const SHIPPING = {
  standard: { label: 'Standardversand', text: 'Lieferung in 2–4 Werktagen', cents: 390 },
  express: { label: 'Expressversand', text: 'Lieferung in 1–2 Werktagen', cents: 990 },
};

export const PAYMENT = {
  rechnung: { label: 'Kauf auf Rechnung', text: 'Bezahlen Sie bequem innerhalb von 14 Tagen nach Erhalt.' },
  vorkasse: { label: 'Vorkasse / Überweisung', text: 'Wir versenden, sobald Ihre Überweisung eingegangen ist.' },
  'paypal-demo': { label: 'PayPal (Demo)', text: 'Simulierte Zahlung – es wird keine Verbindung zu PayPal aufgebaut.' },
};

export const ORDER_STATUS = ['eingegangen', 'in Bearbeitung', 'versendet', 'zugestellt', 'storniert'];

export const STATUS_LABEL = {
  eingegangen: 'Eingegangen',
  'in Bearbeitung': 'In Bearbeitung',
  versendet: 'Versendet',
  zugestellt: 'Zugestellt',
  storniert: 'Storniert',
};

/** Mindestlänge für Kundenpasswörter – wie auf dem Server */
export const MIN_PASSWORD_LENGTH = 8;
/** Hinweis unter jedem Feld „neues Passwort“ */
export const PASSWORD_HINT = `Mindestens ${MIN_PASSWORD_LENGTH} Zeichen, mit Groß- und Kleinbuchstaben, einer Ziffer und einem Sonderzeichen.`;

export const SORTS = [
  { value: 'relevance', label: 'Beste Ergebnisse' },
  { value: 'price-asc', label: 'Preis: niedrigster zuerst' },
  { value: 'price-desc', label: 'Preis: höchster zuerst' },
  { value: 'title', label: 'Titel: A–Z' },
  { value: 'newest', label: 'Neu eingetroffen' },
];

/** Versandkosten wie auf dem Server (nur zur Anzeige – maßgeblich ist der Server) */
export function shippingCents(subtotalCents, method = 'standard') {
  if (method === 'express') return SHIPPING.express.cents;
  return subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING.standard.cents;
}

// Anfragen von Autoren
export const REQUEST_STATUS = ['eingereicht', 'in Prüfung', 'angenommen', 'abgelehnt', 'zurückgezogen'];
export const REQUEST_LABEL = {
  eingereicht: 'Eingereicht',
  'in Prüfung': 'In Prüfung',
  angenommen: 'Angenommen',
  abgelehnt: 'Abgelehnt',
  zurückgezogen: 'Zurückgezogen',
};
