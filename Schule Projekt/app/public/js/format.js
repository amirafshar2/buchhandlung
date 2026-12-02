// Formatierung und Eingabe-Prüfungen (Geld, Datum, ISBN, Zahlen).

const euroFmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const numFmt = new Intl.NumberFormat('de-DE');
const dateTimeFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long' });

/** Cent-Betrag → „24,90 €" */
export function euro(cents) {
  return euroFmt.format((Number(cents) || 0) / 100);
}

/** Ganzzahl mit Tausenderpunkten */
export function num(n) {
  return numFmt.format(Number(n) || 0);
}

export function formatDateTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : dateTimeFmt.format(d);
}

export function formatDate(iso) {
  // Reines Datum „2026-12-04“ als lokalen Tag lesen (sonst verrutscht es je nach Zeitzone)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : dateFmt.format(d);
}

/** Einzahl/Mehrzahl: plural(1, 'Titel', 'Titel'), plural(3, 'Artikel', 'Artikel') */
export function plural(n, one, many) {
  return `${num(n)} ${n === 1 ? one : many}`;
}

/**
 * Euro-Eingabe mit Komma („24,90", „1.234,5", „24.90", „24") in Cent umrechnen.
 * Rechnet ohne Gleitkomma, damit keine Rundungsfehler entstehen.
 * @returns {{ok:true, cents:number} | {ok:false, error:string}}
 */
export function parseEuro(input) {
  let s = String(input ?? '').trim().replace(/\s|€/g, '');
  if (!s) return { ok: false, error: 'Bitte einen Preis angeben.' };
  if (s.includes(',')) {
    // Deutsches Format: Punkte sind Tausendertrenner
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // „1.234" ohne Komma als Tausenderformat lesen
    s = s.replace(/\./g, '');
  }
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return { ok: false, error: 'Bitte einen gültigen Preis wie 24,90 eingeben.' };
  const cents = Number(m[1]) * 100 + Number((m[2] || '0').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > 10_000_000) {
    return { ok: false, error: 'Der Preis darf höchstens 100.000,00 € betragen.' };
  }
  return { ok: true, cents };
}

/** Cent → Eingabetext „24,90" (ohne Tausenderpunkte, damit er wieder lesbar ist) */
export function centsToInput(cents) {
  return ((Number(cents) || 0) / 100).toFixed(2).replace('.', ',');
}

/** Filter-Preis („12,5") → Zahl in Euro oder null */
export function parseEuroNumber(input) {
  // Gleiche Regeln wie parseEuro („1.234,50" = 1234,50 €), damit Filter und Formular übereinstimmen
  if (!String(input ?? '').trim()) return null;
  const r = parseEuro(input);
  return r.ok ? r.cents / 100 : NaN;
}

/** ISBN-10 oder ISBN-13 mit Prüfziffer prüfen (Bindestriche/Leerzeichen erlaubt) */
export function isValidIsbn(input) {
  const s = String(input ?? '').replace(/[-\s]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const d = s[i] === 'X' ? 10 : Number(s[i]);
      sum += (10 - i) * d;
    }
    return sum % 11 === 0;
  }
  if (/^\d{13}$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 ? 3 : 1);
    return sum % 10 === 0;
  }
  return false;
}

/** Einfache E-Mail-Prüfung (der Server prüft verbindlich) */
export function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s ?? '').trim());
}
