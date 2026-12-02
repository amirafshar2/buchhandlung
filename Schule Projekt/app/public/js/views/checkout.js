// Kasse in vier Schritten: Adresse → Versand → Zahlung → Prüfen & bestellen.
// Bestellen nur mit Kundenkonto (Story 1). Die Adresse kommt aus dem Konto und kann
// dort gespeichert werden (Story 13). Die Eingaben bleiben während der Sitzung im Speicher,
// damit ein Wechsel zum Warenkorb und zurück nichts löscht.
import { api } from '../api.js';
import { navigate } from '../router.js';
import { cart, saveLastOrder, getRole, getCustomer, setCustomer } from '../store.js';
import { loadCartLines, subtotalOf } from '../cart-data.js';
import {
  html, mount, icon, setTitle, errorAlert, emptyState, busy,
  setFieldError,
} from '../ui.js';
import { coverHtml } from '../components.js';
import { euro } from '../format.js';
import { SHIPPING, PAYMENT, FREE_SHIPPING_FROM_CENTS, shippingCents } from '../constants.js';

const STEPS = ['Adresse', 'Versand', 'Zahlung', 'Prüfen & bestellen'];

const ADDRESS_FIELDS = ['name', 'street', 'zip', 'city'];

// Sitzungszustand der Kasse
const state = {
  step: 0,
  customerId: null,
  customer: { name: '', street: '', zip: '', city: '' },
  saveAddress: true,
  shipping: 'standard',
  payment: 'rechnung',
};

/** Adresse aus dem Kundenkonto übernehmen (einmal je angemeldetem Kunden) */
function prefill(account) {
  if (!account || state.customerId === account.id) return;
  state.customerId = account.id;
  state.step = 0;
  for (const k of ADDRESS_FIELDS) state.customer[k] = account[k] || '';
}

/** Clientseitige Prüfung der Adresse (Server prüft verbindlich) */
function validateAddress(c) {
  const e = {};
  if (!c.name.trim()) e.name = 'Bitte Vor- und Nachnamen angeben.';
  else if (c.name.trim().length > 120) e.name = 'Höchstens 120 Zeichen.';
  if (!c.street.trim()) e.street = 'Bitte Straße und Hausnummer angeben.';
  else if (c.street.trim().length > 200) e.street = 'Höchstens 200 Zeichen.';
  if (!c.zip.trim()) e.zip = 'Bitte die Postleitzahl angeben.';
  else if (!/^\d{4,5}$/.test(c.zip.trim())) e.zip = 'Die Postleitzahl besteht aus 4 oder 5 Ziffern.';
  if (!c.city.trim()) e.city = 'Bitte den Ort angeben.';
  else if (c.city.trim().length > 120) e.city = 'Höchstens 120 Zeichen.';
  return e;
}

export async function renderCheckout(ctx, main) {
  setTitle('Kasse');
  mount(main, html`
    <div class="container page">
      <header class="page-head"><h1 class="page-title" tabindex="-1">Kasse</h1></header>
      <div id="co-body" aria-busy="true"><div class="skeleton" style="height:360px"></div></div>
    </div>`);
  const body = main.querySelector('#co-body');

  // Ohne Kundenkonto keine Bestellung: zur Anmeldung, danach zurück zur Kasse
  if (getRole() !== 'kunde') {
    body.removeAttribute('aria-busy');
    mount(body, emptyState({
      iconName: 'user',
      title: 'Bitte melden Sie sich an',
      text: getRole() === 'admin'
        ? 'Sie sind als Admin angemeldet. Bestellen können nur Kundenkonten – wechseln Sie oben rechts zu „Gast“ und melden Sie sich als Kunde an.'
        : 'Zum Bestellen brauchen Sie ein Kundenkonto. Ihr Warenkorb bleibt dabei erhalten.',
      actions: getRole() === 'admin' ? '' : html`
        <a class="btn btn-primary" href="#/anmelden?weiter=%2Fkasse&hinweis=kasse">Anmelden</a>
        <a class="btn btn-outline" href="#/registrieren?weiter=%2Fkasse">Konto anlegen</a>`,
    }));
    return;
  }
  prefill(getCustomer());
  // Aktuelle Kontodaten holen (Adresse könnte in einem anderen Tab geändert worden sein)
  api.profile().then((p) => { setCustomer(p); }).catch(() => {});

  let lines;
  let notices;
  try {
    ({ lines, notices } = await loadCartLines());
  } catch (err) {
    if (!ctx.isCurrent()) return;
    body.removeAttribute('aria-busy');
    mount(body, errorAlert('Der Warenkorb konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  if (!lines.length) {
    mount(body, emptyState({
      iconName: 'cart',
      title: 'Nichts zum Bestellen',
      text: notices.length ? notices.join(' ') : 'Ihr Warenkorb ist leer. Legen Sie zuerst ein Buch hinein.',
      actions: html`<a class="btn btn-primary" href="#/suche">Sortiment entdecken</a>`,
    }));
    return;
  }

  // Ab einem Neuaufruf der Kasse mit Schritt 1 beginnen, wenn die Adresse fehlt
  if (Object.keys(validateAddress(state.customer)).length) state.step = 0;

  let serverError = null; // Fehlertext aus dem letzten Bestellversuch
  let fieldErrors = {};   // Feldfehler (Schritt 1)

  const draw = ({ focusStep = false } = {}) => {
    const subtotal = subtotalOf(lines);
    const ship = shippingCents(subtotal, state.shipping);

    mount(body, html`
      <div class="cart-layout">
        <div>
          <ol class="steps" aria-label="Schritte der Bestellung">
            ${STEPS.map((name, i) => html`
              <li class="step ${i < state.step ? 'is-done' : ''}" ${i === state.step ? html`aria-current="step"` : ''}>
                <span class="step-label">
                  <span class="step-num">${i < state.step ? icon('check', { size: 13, stroke: 2.6 }) : i + 1}</span>
                  <span class="step-name">${name}</span>
                  ${i < state.step ? html`<span class="visually-hidden">(erledigt)</span>` : ''}
                </span>
              </li>`)}
          </ol>
          ${notices.length ? html`<div class="notices" role="status">${notices.map((n) => html`<p class="alert">${icon('info', { size: 20 })}<span>${n}</span></p>`)}</div>` : ''}
          <div id="step-slot">${stepView(subtotal, ship)}</div>
        </div>
        ${summary(lines, subtotal, ship)}
      </div>`);

    wireStep();
    if (focusStep) body.querySelector('.checkout-step-title')?.focus();
  };

  const goTo = (step) => {
    state.step = step;
    serverError = null;
    notices = [];
    draw({ focusStep: true });
    body.querySelector('.steps')?.scrollIntoView({ block: 'nearest' });
  };

  // --- Inhalte der Schritte ------------------------------------------------
  function stepView(subtotal, ship) {
    const c = state.customer;
    switch (state.step) {
      case 0: return html`
        <form class="checkout-step" id="step-form" novalidate>
          <h2 class="checkout-step-title" tabindex="-1">Lieferadresse</h2>
          ${Object.keys(fieldErrors).length ? errorAlert('Bitte prüfen Sie Ihre Angaben.', '', html`
            <ul>${Object.entries(fieldErrors).map(([k, m]) => html`<li><a href="#co-${k}" data-jump="co-${k}">${m}</a></li>`)}</ul>`) : ''}
          <div class="form-grid">
            ${field('name', 'Vor- und Nachname', c.name, 'col-6', 'name')}
            <div class="field col-6">
              <span class="label">E-Mail-Adresse</span>
              <p class="input input-static">${getCustomer()?.email || ''}</p>
              <p class="hint">Aus Ihrem Konto – hierhin geht die Bestellbestätigung.</p>
            </div>
            ${field('street', 'Straße und Hausnummer', c.street, 'col-6', 'street-address')}
            ${field('zip', 'PLZ', c.zip, 'col-2', 'postal-code', 'text', '', 'numeric')}
            ${field('city', 'Ort', c.city, 'col-4', 'address-level2')}
          </div>
          <label class="check">
            <input type="checkbox" name="saveAddress" ${state.saveAddress ? html`checked` : ''}>
            <span>Adresse in meinem Konto speichern</span>
          </label>
          <div class="checkout-nav">
            <a class="btn btn-ghost" href="#/warenkorb">${icon('arrowLeft', { size: 18 })} Zum Warenkorb</a>
            <button class="btn btn-primary btn-lg" type="submit">Weiter zum Versand ${icon('arrowRight', { size: 18 })}</button>
          </div>
        </form>`;

      case 1: return html`
        <form class="checkout-step" id="step-form" novalidate>
          <h2 class="checkout-step-title" tabindex="-1">Versandart</h2>
          <fieldset>
            <legend class="visually-hidden">Versandart wählen</legend>
            <div class="choice-list">
              ${Object.entries(SHIPPING).map(([key, s]) => {
                const cost = shippingCents(subtotal, key);
                return html`
                <label class="choice">
                  <input type="radio" name="shipping" value="${key}" ${state.shipping === key ? html`checked` : ''}>
                  <span><span class="choice-title">${s.label}</span><span class="choice-text" style="display:block">${s.text}${key === 'standard' ? ` · ab ${euro(FREE_SHIPPING_FROM_CENTS)} kostenlos` : ''}</span></span>
                  <span class="choice-aside price">${cost === 0 ? 'kostenlos' : euro(cost)}</span>
                </label>`;
              })}
            </div>
          </fieldset>
          <div class="checkout-nav">
            <button class="btn btn-ghost" type="button" data-back>${icon('arrowLeft', { size: 18 })} Zurück</button>
            <button class="btn btn-primary btn-lg" type="submit">Weiter zur Zahlung ${icon('arrowRight', { size: 18 })}</button>
          </div>
        </form>`;

      case 2: return html`
        <form class="checkout-step" id="step-form" novalidate>
          <h2 class="checkout-step-title" tabindex="-1">Zahlungsart</h2>
          <p class="demo-note">${icon('info', { size: 20 })}<span><strong>Demo-Shop:</strong> Es findet keine echte Zahlung statt. Es werden keine Bank- oder Kontodaten abgefragt.</span></p>
          <fieldset>
            <legend class="visually-hidden">Zahlungsart wählen</legend>
            <div class="choice-list">
              ${Object.entries(PAYMENT).map(([key, p]) => html`
                <label class="choice">
                  <input type="radio" name="payment" value="${key}" ${state.payment === key ? html`checked` : ''}>
                  <span><span class="choice-title">${p.label}</span><span class="choice-text" style="display:block">${p.text}</span></span>
                  <span class="choice-aside">${icon(key === 'rechnung' ? 'receipt' : key === 'vorkasse' ? 'wallet' : 'shield', { size: 22, stroke: 1.4 })}</span>
                </label>`)}
            </div>
          </fieldset>
          <div class="checkout-nav">
            <button class="btn btn-ghost" type="button" data-back>${icon('arrowLeft', { size: 18 })} Zurück</button>
            <button class="btn btn-primary btn-lg" type="submit">Weiter zur Prüfung ${icon('arrowRight', { size: 18 })}</button>
          </div>
        </form>`;

      default: return html`
        <form class="checkout-step" id="step-form" novalidate>
          <h2 class="checkout-step-title" tabindex="-1">Prüfen &amp; bestellen</h2>
          ${serverError ? serverError : ''}
          <div class="review-grid">
            <div class="review-block">
              <div class="review-head"><h3 class="review-label">Lieferadresse</h3><button class="link-btn" type="button" data-goto="0">Ändern</button></div>
              <p>${c.name}<br>${c.street}<br>${c.zip} ${c.city}</p>
              <p class="muted">${getCustomer()?.email || ''}</p>
            </div>
            <div class="review-block">
              <div class="review-head"><h3 class="review-label">Versand</h3><button class="link-btn" type="button" data-goto="1">Ändern</button></div>
              <p>${SHIPPING[state.shipping].label}</p>
              <p class="muted">${SHIPPING[state.shipping].text} · ${ship === 0 ? 'kostenlos' : euro(ship)}</p>
            </div>
            <div class="review-block">
              <div class="review-head"><h3 class="review-label">Zahlung</h3><button class="link-btn" type="button" data-goto="2">Ändern</button></div>
              <p>${PAYMENT[state.payment].label}</p>
              <p class="muted">Demo – keine echte Zahlung</p>
            </div>
          </div>
          <div>
            <div class="review-head"><h3 class="review-label">Artikel</h3><a class="link-btn" href="#/warenkorb">Warenkorb bearbeiten</a></div>
            <ul class="review-items">
              ${lines.map((l) => html`
                <li class="review-item">
                  ${coverHtml(l.book, { thumb: true })}
                  <div><p class="review-item-title">${l.book.title}</p><p class="muted">${l.book.author} · ${l.qty} × <span class="price">${euro(l.book.priceCents)}</span></p></div>
                  <p class="price"><strong>${euro(l.book.priceCents * l.qty)}</strong></p>
                </li>`)}
            </ul>
          </div>
          <div class="checkout-nav">
            <button class="btn btn-ghost" type="button" data-back>${icon('arrowLeft', { size: 18 })} Zurück</button>
            <button class="btn btn-primary btn-lg" type="submit" id="place-order">Jetzt kaufen · <span class="price">${euro(subtotal + ship)}</span></button>
          </div>
          <p class="summary-note">Mit dem Klick auf „Jetzt kaufen“ wird eine Demo-Bestellung angelegt. Es wird nichts berechnet.</p>
        </form>`;
    }
  }

  function field(name, label, value, cls, autocomplete, type = 'text', hint = '', inputmode = '') {
    const err = fieldErrors[name];
    return html`
      <div class="field ${cls}">
        <label class="label" for="co-${name}">${label}</label>
        <input class="input" id="co-${name}" name="${name}" type="${type}" value="${value}" autocomplete="${autocomplete}"
          ${inputmode ? html`inputmode="${inputmode}"` : ''} required aria-required="true"
          ${hint ? html`aria-describedby="hint-${name}"` : ''}>
        ${hint ? html`<p class="hint" id="hint-${name}">${hint}</p>` : ''}
      </div>`;
  }

  // --- Verdrahtung ---------------------------------------------------------
  function wireStep() {
    const form = body.querySelector('#step-form');
    if (!form) return;

    // Feldfehler aus dem letzten Versuch anzeigen
    if (state.step === 0) {
      for (const [k, m] of Object.entries(fieldErrors)) setFieldError(form, k, m);
      form.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById(a.dataset.jump)?.focus();
      }));
      // Eingaben laufend merken, Fehler beim Korrigieren entfernen
      form.addEventListener('input', (e) => {
        const t = e.target;
        if (!ADDRESS_FIELDS.includes(t.name)) return;
        state.customer[t.name] = t.value;
        if (fieldErrors[t.name] && !validateAddress(state.customer)[t.name]) {
          delete fieldErrors[t.name];
          setFieldError(form, t.name, '');
        }
      });
    }

    form.querySelector('[data-back]')?.addEventListener('click', () => goTo(state.step - 1));
    form.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.goto))));

    form.addEventListener('change', (e) => {
      if (e.target.name === 'shipping') { state.shipping = e.target.value; refreshSummary(); }
      if (e.target.name === 'payment') state.payment = e.target.value;
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.step === 0) {
        for (const k of ADDRESS_FIELDS) state.customer[k] = form.elements[k].value;
        state.saveAddress = form.elements.saveAddress.checked;
        fieldErrors = validateAddress(state.customer);
        if (Object.keys(fieldErrors).length) {
          draw();
          body.querySelector('.alert-error')?.scrollIntoView({ block: 'nearest' });
          body.querySelector('[aria-invalid="true"]')?.focus();
          return;
        }
        goTo(1);
      } else if (state.step < 3) {
        goTo(state.step + 1);
      } else {
        await placeOrder(form.querySelector('#place-order'));
      }
    });
  }

  // Nur die Übersicht neu zeichnen (z. B. bei anderer Versandart)
  function refreshSummary() {
    const subtotal = subtotalOf(lines);
    const ship = shippingCents(subtotal, state.shipping);
    const old = body.querySelector('.summary');
    const tmp = document.createElement('div');
    mount(tmp, summary(lines, subtotal, ship));
    old.replaceWith(tmp.firstElementChild);
  }

  async function placeOrder(button) {
    const reset = busy(button, 'Bestellung wird gesendet …');
    const payload = {
      items: lines.map((l) => ({ bookId: l.book.id, qty: l.qty })),
      customer: Object.fromEntries(ADDRESS_FIELDS.map((k) => [k, state.customer[k].trim()])),
      shipping: state.shipping,
      payment: state.payment,
      saveAddress: state.saveAddress,
    };
    try {
      const order = await api.createOrder(payload);
      // Die Bestellung ist angelegt – Warenkorb leeren, auch wenn inzwischen eine andere
      // Seite angezeigt wird (sonst droht eine doppelte Bestellung).
      saveLastOrder(order);
      cart.clear();
      if (state.saveAddress) {
        const acc = getCustomer();
        if (acc) setCustomer({ ...acc, ...payload.customer });
      }
      // Für die nächste Bestellung Versand/Zahlung behalten, Schritt zurücksetzen
      state.step = 0;
      if (!ctx.isCurrent()) return;
      navigate(`/bestellt/${encodeURIComponent(order.number)}`, { replace: true });
    } catch (err) {
      if (!ctx.isCurrent()) return;
      reset();
      await handleOrderError(err);
    }
  }

  async function handleOrderError(err) {
    // Feldfehler der Adresse → zurück zu Schritt 1
    const f = err.fields || {};
    const addr = {};
    for (const [k, m] of Object.entries(f)) {
      const key = k.replace(/^customer\./, '');
      if (ADDRESS_FIELDS.includes(key)) addr[key] = m;
    }
    if (err.status === 400 && Object.keys(addr).length) {
      fieldErrors = addr;
      state.step = 0;
      draw({ focusStep: true });
      return;
    }

    if (err.status === 409) {
      // Bestand reicht nicht: Warenkorb korrigieren und Hinweis zeigen
      const { bookId, available } = err.data || {};
      if (bookId && Number.isFinite(Number(available))) {
        const n = Math.max(0, Number(available));
        if (n === 0) cart.remove(bookId); else cart.setQty(bookId, n);
      }
      try {
        ({ lines, notices } = await loadCartLines());
      } catch { /* Anzeige unten genügt */ }
      if (!ctx.isCurrent()) return;
      if (!lines.length) {
        mount(body, html`${errorAlert('Bestellung nicht möglich', err.message)}<div style="margin-top:24px">${emptyState({
          iconName: 'cart', title: 'Ihr Warenkorb ist jetzt leer',
          text: 'Die gewünschten Bücher sind leider nicht mehr verfügbar.',
          actions: html`<a class="btn btn-primary" href="#/suche">Sortiment entdecken</a>`,
        })}</div>`);
        return;
      }
      serverError = errorAlert('Bestellung nicht möglich – Bestand hat sich geändert', err.message,
        html`<p>Wir haben die Mengen an den aktuellen Bestand angepasst. Bitte prüfen Sie die Bestellung und senden Sie sie erneut ab.</p>`);
      draw();
      body.querySelector('.alert-error')?.scrollIntoView({ block: 'nearest' });
      body.querySelector('.checkout-step-title')?.focus({ preventScroll: true });
      return;
    }

    const extra = Object.keys(f).length
      ? html`<ul>${Object.values(f).map((m) => html`<li>${m}</li>`)}</ul>`
      : '';
    serverError = errorAlert('Die Bestellung konnte nicht abgeschlossen werden.', err.message, extra);
    draw();
    body.querySelector('.alert-error')?.scrollIntoView({ block: 'nearest' });
  }

  draw();
}

/** Bestellübersicht rechts */
function summary(lines, subtotal, ship) {
  const count = lines.reduce((s, l) => s + l.qty, 0);
  return html`
    <aside class="summary" aria-labelledby="co-summary-title">
      <h2 class="summary-title" id="co-summary-title">Ihre Bestellung</h2>
      <ul class="summary-items">
        ${lines.map((l) => html`
          <li class="summary-item">
            ${coverHtml(l.book, { thumb: true })}
            <div><p class="summary-item-title">${l.book.title}</p><p class="summary-item-qty">Menge: ${l.qty}</p></div>
            <p class="price">${euro(l.book.priceCents * l.qty)}</p>
          </li>`)}
      </ul>
      <dl class="summary-rows">
        <div class="summary-row"><dt>Zwischensumme (${count} Artikel)</dt><dd class="price">${euro(subtotal)}</dd></div>
        <div class="summary-row"><dt>Versand</dt><dd class="price">${ship === 0 ? 'kostenlos' : euro(ship)}</dd></div>
      </dl>
      <dl><div class="summary-total"><dt>Gesamt<small>inkl. MwSt.</small></dt><dd class="price">${euro(subtotal + ship)}</dd></div></dl>
      <p class="summary-note">Die endgültigen Preise berechnet der Server beim Absenden.</p>
    </aside>`;
}
