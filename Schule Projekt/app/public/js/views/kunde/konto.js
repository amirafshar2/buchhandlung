// Mein Konto: Adresse (Story 13), Bestellhistorie (Story 17), Sendungsverfolgung (Story 21).
import { api } from '../../api.js';
import { setCustomer, getCustomer } from '../../store.js';
import { html, mount, icon, setTitle, toast, busy, setFieldError, clearFieldErrors, errorAlert, emptyState } from '../../ui.js';
import { euro, formatDate, formatDateTime } from '../../format.js';
import { SHIPPING, PAYMENT } from '../../constants.js';
import { breadcrumbs } from '../../components.js';

const NAV = [
  { href: '#/konto', label: 'Meine Daten', icon: 'user' },
  { href: '#/konto/bestellungen', label: 'Meine Bestellungen', icon: 'package' },
  { href: '#/merkliste', label: 'Merkliste', icon: 'heart' },
];

/** Gemeinsames Gerüst der Kontoseiten */
export function accountShell(main, active, title, sub = '') {
  mount(main, html`
    <div class="container page">
      ${breadcrumbs([{ label: 'Startseite', href: '#/' }, { label: 'Mein Konto', href: '#/konto' }, ...(active === '#/konto' ? [] : [{ label: title }])])}
      <header class="page-head">
        <h1 class="page-title" tabindex="-1">${title}</h1>
        ${sub ? html`<p class="page-sub">${sub}</p>` : ''}
      </header>
      <nav class="account-tabs" aria-label="Mein Konto">
        ${NAV.map((n) => html`<a href="${n.href}" ${n.href === active ? html`aria-current="page"` : ''}>${icon(n.icon, { size: 17 })}<span>${n.label}</span></a>`)}
      </nav>
      <div id="acc-body"></div>
    </div>`);
  return main.querySelector('#acc-body');
}

// ---------------------------------------------------------------------------
// Meine Daten: Name und Lieferadresse speichern (Story 13)
// ---------------------------------------------------------------------------
export async function renderKonto(ctx, main) {
  setTitle('Mein Konto');
  const c0 = getCustomer();
  const body = accountShell(main, '#/konto', 'Mein Konto', c0 ? `Angemeldet als ${c0.email}` : '');
  mount(body, html`<div class="skeleton" style="height:320px"></div>`);
  let c;
  try {
    c = await api.profile();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Ihre Daten konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  setCustomer(c);

  const field = (name, label, value, cls, autocomplete, inputmode = '') => html`
    <div class="field ${cls}">
      <label class="label" for="pf-${name}">${label}</label>
      <input class="input" id="pf-${name}" name="${name}" value="${value}" autocomplete="${autocomplete}" ${inputmode ? html`inputmode="${inputmode}"` : ''}>
    </div>`;

  mount(body, html`
    <form class="form-card" id="pf-form" novalidate>
      <h2 class="form-card-title">Name und Lieferadresse</h2>
      <p class="hint">Die Adresse wird an der Kasse automatisch eingetragen.</p>
      <div id="pf-error"></div>
      <div class="form-grid">
        ${field('name', 'Vor- und Nachname', c.name, 'col-6', 'name')}
        <div class="field col-6">
          <span class="label">E-Mail-Adresse</span>
          <p class="input input-static">${c.email}</p>
        </div>
        ${field('street', 'Straße und Hausnummer', c.street, 'col-6', 'street-address')}
        ${field('zip', 'PLZ', c.zip, 'col-2', 'postal-code', 'numeric')}
        ${field('city', 'Ort', c.city, 'col-4', 'address-level2')}
      </div>
      <div class="form-footer">
        <p class="hint">Kunde seit ${formatDate(c.createdAt)}</p>
        <button class="btn btn-primary" type="submit">Speichern</button>
      </div>
    </form>`);

  const form = body.querySelector('#pf-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    form.querySelector('#pf-error').innerHTML = '';
    const data = Object.fromEntries(['name', 'street', 'zip', 'city'].map((k) => [k, form.elements[k].value.trim()]));
    const errors = {};
    if (!data.name) errors.name = 'Bitte Vor- und Nachnamen angeben.';
    if (data.zip && !/^\d{4,5}$/.test(data.zip)) errors.zip = 'Die Postleitzahl besteht aus 4 oder 5 Ziffern.';
    for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
    if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]').focus(); return; }

    const reset = busy(form.querySelector('[type="submit"]'), 'Speichern …');
    try {
      setCustomer(await api.updateProfile(data));
      reset();
      toast('Ihre Daten sind gespeichert.', { type: 'success' });
    } catch (err) {
      reset();
      if (err.status === 401) return;
      for (const [k, m] of Object.entries(err.fields || {})) setFieldError(form, k, m);
      mount(form.querySelector('#pf-error'), errorAlert('Nicht gespeichert', err.message));
    }
  });
}

// ---------------------------------------------------------------------------
// Bestellhistorie (Story 17)
// ---------------------------------------------------------------------------
const statusTag = (o) => html`<span class="tag ${o.status === 'zugestellt' ? 'tag-solid' : o.status === 'storniert' ? 'tag-muted' : ''}">${o.statusLabel}</span>`;

export async function renderMeineBestellungen(ctx, main) {
  setTitle('Meine Bestellungen');
  const body = accountShell(main, '#/konto/bestellungen', 'Meine Bestellungen', 'Alle Ihre Bestellungen, neueste zuerst.');
  mount(body, html`<div class="skeleton" style="height:240px"></div>`);
  let orders;
  try {
    orders = await api.myOrders();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Die Bestellungen konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  if (!orders.length) {
    mount(body, emptyState({
      iconName: 'package', title: 'Noch keine Bestellungen',
      text: 'Sobald Sie etwas bestellen, sehen Sie es hier – mit Datum und Status.',
      actions: html`<a class="btn btn-primary" href="#/suche">Sortiment entdecken</a>`,
    }));
    return;
  }
  mount(body, html`
    <div class="table-wrap">
      <table class="table table-cards">
        <caption class="visually-hidden">Meine Bestellungen</caption>
        <thead><tr>
          <th scope="col">Bestellnummer</th><th scope="col">Bestelldatum</th><th scope="col">Artikel</th>
          <th scope="col" class="is-num">Summe</th><th scope="col">Status</th><th scope="col">Lieferung</th>
        </tr></thead>
        <tbody>
          ${orders.map((o) => html`
            <tr>
              <td data-label="Nummer" class="is-primary"><a class="num" href="#/konto/bestellung/${encodeURIComponent(o.number)}"><strong>${o.number}</strong></a></td>
              <td data-label="Datum">${formatDateTime(o.createdAt)}</td>
              <td data-label="Artikel">${o.items.map((it) => `${it.qty} × ${it.title}`).join(', ')}</td>
              <td data-label="Summe" class="is-num"><strong>${euro(o.totalCents)}</strong></td>
              <td data-label="Status">${statusTag(o)}</td>
              <td data-label="Lieferung">${deliveryText(o)}</td>
            </tr>`)}
        </tbody>
      </table>
    </div>`);
}

function deliveryText(o) {
  if (o.status === 'storniert') return '–';
  if (o.status === 'zugestellt') return `zugestellt am ${formatDate(o.deliveredAt || o.estimatedDelivery)}`;
  return o.estimatedDelivery ? `voraussichtlich ${formatDate(o.estimatedDelivery)}` : '–';
}

// ---------------------------------------------------------------------------
// Eine Bestellung mit Sendungsverfolgung (Story 21) – aktualisiert sich selbst
// ---------------------------------------------------------------------------
const REFRESH_MS = 15_000;

export async function renderBestellung(ctx, main) {
  const number = ctx.params.nummer;
  setTitle(`Bestellung ${number}`);
  const body = accountShell(main, '#/konto/bestellungen', `Bestellung ${number}`);
  mount(body, html`<div class="skeleton" style="height:320px"></div>`);

  const load = async ({ quiet = false } = {}) => {
    let o;
    try {
      o = await api.myOrder(number);
    } catch (err) {
      if (!ctx.isCurrent() || err.status === 401) return false;
      if (!quiet) mount(body, errorAlert('Diese Bestellung konnte nicht geladen werden.', err.message, html`<p><a href="#/konto/bestellungen">Zu meinen Bestellungen</a></p>`));
      return quiet; // stilles Nachladen: beim nächsten Mal erneut versuchen
    }
    if (!ctx.isCurrent()) return false;
    mount(body, orderDetail(o));
    return !['zugestellt', 'storniert'].includes(o.status);
  };

  // Versandstatus aktualisiert sich: alle 15 Sekunden neu laden, solange die Seite offen ist
  let keepGoing = await load();
  while (keepGoing) {
    await new Promise((r) => setTimeout(r, REFRESH_MS));
    if (!ctx.isCurrent() || document.hidden) { keepGoing = ctx.isCurrent(); continue; }
    keepGoing = await load({ quiet: true });
  }
}

function orderDetail(o) {
  return html`
    <section class="tracking-card" aria-labelledby="tr-title">
      <div class="tracking-head">
        <div>
          <h2 class="section-title" id="tr-title">Sendungsverfolgung</h2>
          <p class="muted">Bestellt am ${formatDateTime(o.createdAt)}</p>
        </div>
        <div class="tracking-eta">
          <p class="muted">${o.status === 'zugestellt' ? 'Zugestellt am' : o.status === 'storniert' ? 'Status' : 'Voraussichtliche Lieferung'}</p>
          <p class="tracking-eta-date">${o.status === 'storniert' ? 'Storniert' : formatDate(o.status === 'zugestellt' ? (o.deliveredAt || o.estimatedDelivery) : o.estimatedDelivery)}</p>
        </div>
      </div>
      <ol class="tracking" aria-label="Status der Bestellung">
        ${o.tracking.map((t) => html`
          <li class="tracking-step ${t.done ? 'is-done' : ''} ${t.current ? 'is-current' : ''}" ${t.current ? html`aria-current="step"` : ''}>
            <span class="tracking-dot">${t.done ? icon('check', { size: 13, stroke: 2.6 }) : ''}</span>
            <span class="tracking-label">${t.label}</span>
            <span class="tracking-time">${t.at ? formatDateTime(t.at) : 'ausstehend'}</span>
          </li>`)}
      </ol>
      <p class="hint" aria-live="polite">Diese Seite aktualisiert sich automatisch.</p>
    </section>

    <section aria-labelledby="od-title" style="margin-top:32px">
      <h2 class="section-title" id="od-title">Bestellte Artikel</h2>
      <ul class="review-items">
        ${o.items.map((it) => html`
          <li class="review-item" style="grid-template-columns:minmax(0,1fr) auto">
            <div><p class="review-item-title"><a href="#/buch/${encodeURIComponent(it.bookId)}">${it.title}</a></p><p class="muted">${it.author} · ${it.qty} × <span class="price">${euro(it.priceCents)}</span></p></div>
            <p class="price"><strong>${euro(it.priceCents * it.qty)}</strong></p>
          </li>`)}
      </ul>
      <div class="review-grid" style="margin-top:24px">
        <div class="review-block">
          <h3 class="review-label">Lieferadresse</h3>
          <p>${o.customer.name}<br>${o.customer.street}<br>${o.customer.zip} ${o.customer.city}</p>
        </div>
        <div class="review-block">
          <h3 class="review-label">Versand &amp; Zahlung</h3>
          <p>${SHIPPING[o.shipping]?.label || o.shipping}</p>
          <p>${PAYMENT[o.payment]?.label || o.payment}</p>
        </div>
        <div class="review-block">
          <h3 class="review-label">Summe</h3>
          <p>Zwischensumme <span class="price">${euro(o.subtotalCents)}</span></p>
          <p>Versand <span class="price">${o.shippingCents ? euro(o.shippingCents) : 'kostenlos'}</span></p>
          <p><strong>Gesamt <span class="price">${euro(o.totalCents)}</span></strong></p>
        </div>
      </div>
    </section>`;
}
