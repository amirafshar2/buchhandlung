// Bestätigungsseite nach erfolgreicher Bestellung (Story 16): Bestellnummer, Bestätigungs-E-Mail.
import { getLastOrder } from '../store.js';
import { html, mount, icon, setTitle } from '../ui.js';
import { euro, formatDateTime, formatDate } from '../format.js';
import { SHIPPING, PAYMENT } from '../constants.js';

export function renderConfirmation(ctx, main) {
  const number = ctx.params.nummer;
  const order = getLastOrder();
  const match = order && order.number === number ? order : null;
  setTitle(`Bestellung ${number}`);

  mount(main, html`
    <div class="container page">
      <div class="confirm">
        <section class="confirm-hero" aria-labelledby="confirm-title">
          <div class="confirm-check">${icon('check', { size: 30, stroke: 1.6 })}</div>
          <h1 class="confirm-title" id="confirm-title" tabindex="-1">Vielen Dank für Ihre Bestellung</h1>
          <p class="confirm-number-label">Bestellnummer</p>
          <p class="confirm-number num">${number}</p>
          <p class="confirm-text">${match
            ? `Eine Bestätigungs-E-Mail mit der Bestellnummer wurde an ${match.customer.email} gesendet.${match.estimatedDelivery ? ` Voraussichtliche Lieferung: ${formatDate(match.estimatedDelivery)}.` : ''}`
            : 'Ihre Bestellung ist eingegangen. Die Bestätigung finden Sie in Ihrem Postfach.'} Dies ist ein Demo-Shop – es wird nichts berechnet.</p>
          <div class="confirm-actions">
            <a class="btn btn-inverse btn-lg" href="#/konto/bestellung/${encodeURIComponent(number)}">Bestellung verfolgen</a>
            <a class="btn btn-inverse btn-lg" href="#/postfach${match ? `?email=${encodeURIComponent(match.customer.email)}` : ''}">E-Mail ansehen</a>
            <a class="btn btn-inverse btn-lg" href="#/suche">Weiter einkaufen</a>
          </div>
        </section>

        ${match ? details(match) : ''}
      </div>
    </div>`);
}

function details(o) {
  const ship = SHIPPING[o.shipping]?.label || o.shipping;
  const pay = PAYMENT[o.payment]?.label || o.payment;
  return html`
    <section aria-labelledby="sum-title">
      <div class="section-head">
        <h2 class="section-title" id="sum-title">Zusammenfassung</h2>
        <p class="muted">${formatDateTime(o.createdAt)}</p>
      </div>
      <div class="review-grid">
        <div class="review-block">
          <h3 class="review-label">Lieferadresse</h3>
          <p>${o.customer.name}<br>${o.customer.street}<br>${o.customer.zip} ${o.customer.city}</p>
        </div>
        <div class="review-block">
          <h3 class="review-label">Versand</h3>
          <p>${ship}</p>
          <p class="muted">${SHIPPING[o.shipping]?.text || ''}</p>
        </div>
        <div class="review-block">
          <h3 class="review-label">Zahlung</h3>
          <p>${pay}</p>
          <p class="muted">${o.payment === 'vorkasse'
            ? 'Im echten Betrieb erhielten Sie hier die Bankverbindung.'
            : o.payment === 'rechnung' ? 'Die Rechnung läge der Sendung bei.' : 'Simulierte Zahlung – nichts wurde abgebucht.'}</p>
        </div>
      </div>

      <ul class="review-items" style="margin-top:28px">
        ${o.items.map((it) => html`
          <li class="review-item" style="grid-template-columns:minmax(0,1fr) auto">
            <div><p class="review-item-title">${it.title}</p><p class="muted">${it.author} · ${it.qty} × <span class="price">${euro(it.priceCents)}</span></p></div>
            <p class="price"><strong>${euro(it.priceCents * it.qty)}</strong></p>
          </li>`)}
      </ul>

      <dl class="summary-rows" style="max-width:380px;margin:20px 0 0 auto">
        <div class="summary-row"><dt>Zwischensumme</dt><dd class="price">${euro(o.subtotalCents)}</dd></div>
        <div class="summary-row"><dt>Versand</dt><dd class="price">${o.shippingCents === 0 ? 'kostenlos' : euro(o.shippingCents)}</dd></div>
        <div class="summary-total"><dt>Gesamt</dt><dd class="price">${euro(o.totalCents)}</dd></div>
      </dl>
    </section>`;
}
