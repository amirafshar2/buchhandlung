// Wiederverwendbare Bausteine: Cover, Produktkarte, Skeletons, Seitenwechsel,
// Brotkrumen, Mengenwahl.
import { html, icon, esc, raw } from './ui.js';
import { euro, num } from './format.js';
import { MAX_QTY_PER_BOOK } from './constants.js';

const enc = encodeURIComponent;

export const bookHref = (id) => `#/buch/${enc(id)}`;
export const fachHref = (name) => `#/fach/${enc(name)}`;

// ---------------------------------------------------------------------------
// Cover
// ---------------------------------------------------------------------------

/** FNV-1a-Hash → stabile Zahl je Buch-ID (gleiche ID = gleicher Deckel) */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Typografischer Ersatzdeckel in Graustufen */
function fallbackCover(book) {
  const h = hash(String(book.id || book.title || ''));
  const variant = (h % 8) + 1;
  // Spielarten 5 und 8 wirken linksbündig besonders gut, sonst per Bit
  const left = variant === 5 || (variant !== 7 && (h >>> 5) % 3 === 0);
  const len = String(book.title || '').length;
  const lenCls = len > 70 ? 'cf-xlong' : len > 34 ? 'cf-long' : '';
  return html`
    <div class="cf cf-v${variant} ${left ? 'cf-left' : ''} ${lenCls}" aria-hidden="true">
      <div class="cf-frame">
        <span class="cf-cat">${book.category || 'Buch'}</span>
        <span class="cf-orn"></span>
        <div class="cf-body">
          <span class="cf-title">${book.title || 'Ohne Titel'}</span>
          <span class="cf-rule"></span>
          <span class="cf-author">${book.author || ''}</span>
        </div>
        <span class="cf-imprint">BdbA</span>
      </div>
    </div>`;
}

/**
 * Cover im Verhältnis 2:3. Das Ersatzcover liegt immer darunter: Es dient als
 * Platzhalter beim Laden und bleibt sichtbar, falls das Bild fehlt.
 */
export function coverHtml(book, { thumb = false, alt = '', eager = false } = {}) {
  const src = typeof book.cover === 'string' && book.cover ? book.cover : '';
  return html`
    <div class="cover ${thumb ? 'cover-thumb' : ''}">
      ${fallbackCover(book)}
      ${src ? html`<img class="cover-img" src="${src}" alt="${alt}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">` : ''}
    </div>`;
}

// Defekte Bilder global abfangen (kein Inline-Handler nötig)
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t instanceof HTMLImageElement && t.classList.contains('cover-img')) t.classList.add('is-broken');
}, true);

// ---------------------------------------------------------------------------
// Bestand
// ---------------------------------------------------------------------------
export function stockInfo(stock) {
  const s = Number(stock) || 0;
  if (s <= 0) return { text: 'Ausverkauft', cls: 'is-out', available: false };
  if (s === 1) return { text: 'Nur noch 1 verfügbar', cls: 'is-low', available: true };
  if (s <= 3) return { text: `Nur noch ${s} verfügbar`, cls: 'is-low', available: true };
  return { text: `${num(s)} verfügbar`, cls: '', available: true };
}

// ---------------------------------------------------------------------------
// Sterne (Story 18/19)
// ---------------------------------------------------------------------------
const STAR = '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>';

/** Fünf Sterne, gefüllt bis zum gerundeten Wert; mit Textalternative für Screenreader */
export function stars(value, { size = 15 } = {}) {
  const n = Math.round(Number(value) || 0);
  const label = `${String(Math.round((Number(value) || 0) * 10) / 10).replace('.', ',')} von 5 Sternen`;
  const one = (on) => raw(`<svg class="star ${on ? 'is-on' : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" focusable="false">${STAR}</svg>`);
  return html`<span class="stars" role="img" aria-label="${label}">${[1, 2, 3, 4, 5].map((i) => one(i <= n))}</span>`;
}

/** Kurzzeile „★★★★☆ 4,5 (3)“ – leer, wenn es noch keine Bewertung gibt */
export function ratingLine(rating, { size = 14 } = {}) {
  if (!rating || !rating.count) return '';
  const avg = String(rating.average).replace('.', ',');
  return html`<p class="rating-line">${stars(rating.average, { size })}<span>${avg} <span class="muted">(${rating.count})</span></span></p>`;
}

// ---------------------------------------------------------------------------
// Produktkarte
// ---------------------------------------------------------------------------
export function productCard(book, { headingLevel = 3 } = {}) {
  const st = stockInfo(book.stock);
  // Überschriftenebene ist eine feste Zahl, nie Nutzereingabe
  const h = headingLevel === 2 ? 'h2' : 'h3';
  return html`
    <li>
      <article class="product-card">
        ${coverHtml(book)}
        <div class="product-card-body">
          <p class="product-card-cat">${book.category}</p>
          ${raw(`<${h} class="product-card-title">`)}<a href="${bookHref(book.id)}">${book.title}</a>${raw(`</${h}>`)}
          <p class="product-card-author">${book.author}</p>
          ${ratingLine(book.rating)}
          <div class="product-card-foot">
            <div class="product-card-price-row">
              <p class="product-card-price price">${euro(book.priceCents)}</p>
              <p class="stock-note ${st.cls}">${st.available && !st.cls ? 'Sofort lieferbar' : st.text}</p>
            </div>
            <button class="btn btn-outline btn-sm btn-block" type="button"
              data-add-to-cart="${book.id}" data-stock="${book.stock}" data-title="${book.title}"
              aria-label="„${book.title}“ in den Warenkorb" ${st.available ? '' : html`disabled`}>
              ${st.available ? 'In den Warenkorb' : 'Ausverkauft'}
            </button>
          </div>
        </div>
      </article>
    </li>`;
}

/** Skeleton-Karten als Ladezustand */
export function skeletonCards(n = 10) {
  return html`${Array.from({ length: n }, () => html`
    <li aria-hidden="true">
      <div class="skeleton skeleton-cover"></div>
      <div class="skeleton skeleton-line w-40"></div>
      <div class="skeleton skeleton-line lg w-80"></div>
      <div class="skeleton skeleton-line w-60"></div>
      <div class="skeleton skeleton-btn"></div>
    </li>`)}`;
}

/** Raster aus Karten bzw. Skeletons */
export function productGrid(books, { label = 'Bücher', busy = false } = {}) {
  return html`
    <div class="grid-wrap">
      <ul class="product-grid" aria-label="${label}" ${busy ? html`aria-busy="true"` : ''}>
        ${busy ? skeletonCards(10) : books.map((b) => productCard(b))}
      </ul>
    </div>`;
}

// ---------------------------------------------------------------------------
// Brotkrumen
// ---------------------------------------------------------------------------
/** items: [{label, href?}] – letzter Eintrag ist die aktuelle Seite */
export function breadcrumbs(items) {
  return html`
    <nav class="breadcrumbs" aria-label="Brotkrumen">
      <ol>
        ${items.map((it, i) => i === items.length - 1
          ? html`<li><span aria-current="page">${it.label}</span></li>`
          : html`<li><a href="${it.href}">${it.label}</a></li>`)}
      </ol>
    </nav>`;
}

// ---------------------------------------------------------------------------
// Seitenwechsel
// ---------------------------------------------------------------------------
/** hrefFor(page) liefert den Link für eine Seite */
export function pagination({ page, pageSize, total, hrefFor }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return '';
  const set = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((p) => set.add(p));
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((p) => set.add(p));
  const list = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);

  const items = [];
  let prev = 0;
  for (const p of list) {
    if (p - prev > 1) items.push(html`<li class="page-gap" aria-hidden="true">…</li>`);
    items.push(p === page
      ? html`<li><span class="page-link" aria-current="page"><span class="visually-hidden">Seite </span>${p}</span></li>`
      : html`<li><a class="page-link" href="${hrefFor(p)}"><span class="visually-hidden">Seite </span>${p}</a></li>`);
    prev = p;
  }

  const edge = (target, label, iconName, disabled) => disabled
    ? html`<li><span class="page-link is-edge is-disabled" aria-hidden="true">${icon(iconName, { size: 16 })}</span></li>`
    : html`<li><a class="page-link is-edge" href="${hrefFor(target)}" aria-label="${label}">${icon(iconName, { size: 16 })}</a></li>`;

  return html`
    <nav class="pagination" aria-label="Seitenwechsel">
      <ul>
        ${edge(page - 1, 'Vorherige Seite', 'chevronLeft', page <= 1)}
        ${items}
        ${edge(page + 1, 'Nächste Seite', 'chevronRight', page >= pages)}
      </ul>
    </nav>`;
}

// ---------------------------------------------------------------------------
// Mengenwahl (−/Zahl/+), begrenzt auf max
// ---------------------------------------------------------------------------
export function qtyStepper({ id, value = 1, max = 1, label = 'Menge' }) {
  const m = Math.max(1, Math.min(Number(max) || 1, MAX_QTY_PER_BOOK));
  return html`
    <div class="qty" data-qty data-max="${m}">
      <button class="qty-btn" type="button" data-qty-step="-1" aria-label="Menge verringern" ${value <= 1 ? html`disabled` : ''}>${icon('minus', { size: 16, stroke: 2 })}</button>
      <label class="visually-hidden" for="${id}">${label}</label>
      <input class="qty-input" id="${id}" type="number" inputmode="numeric" min="1" max="${m}" step="1" value="${value}">
      <button class="qty-btn" type="button" data-qty-step="1" aria-label="Menge erhöhen" ${value >= m ? html`disabled` : ''}>${icon('plus', { size: 16, stroke: 2 })}</button>
    </div>`;
}

/**
 * Verhalten der Mengenwahl verdrahten.
 * onChange(neueMenge) wird nach jeder gültigen Änderung aufgerufen.
 */
export function bindQtyStepper(wrapper, onChange) {
  const input = wrapper.querySelector('.qty-input');
  const minus = wrapper.querySelector('[data-qty-step="-1"]');
  const plus = wrapper.querySelector('[data-qty-step="1"]');
  const max = () => Math.max(1, Number(wrapper.dataset.max) || 1);

  const apply = (v, notify = true) => {
    let n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > max()) n = max();
    input.value = String(n);
    minus.disabled = n <= 1;
    plus.disabled = n >= max();
    if (notify) onChange?.(n);
    return n;
  };

  minus.addEventListener('click', () => apply(Number(input.value) - 1));
  plus.addEventListener('click', () => apply(Number(input.value) + 1));
  input.addEventListener('change', () => apply(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); apply(input.value); }
  });
  return { get value() { return Number(input.value) || 1; }, set: (v) => apply(v, false) };
}

export { esc };
