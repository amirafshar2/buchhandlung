// Warenkorb: Mengen ändern (bis zum Bestand), entfernen, Zwischensumme, Versandhinweis.
import { cart } from '../store.js';
import { loadCartLines, subtotalOf } from '../cart-data.js';
import { html, mount, icon, setTitle, errorAlert, emptyState, toast } from '../ui.js';
import { coverHtml, qtyStepper, bindQtyStepper, bookHref, stockInfo } from '../components.js';
import { euro } from '../format.js';
import { FREE_SHIPPING_FROM_CENTS, shippingCents } from '../constants.js';

export async function renderCart(ctx, main) {
  setTitle('Warenkorb');
  mount(main, html`
    <div class="container page">
      <header class="page-head"><h1 class="page-title" tabindex="-1">Warenkorb</h1></header>
      <div id="cart-body" aria-busy="true">
        <div class="cart-layout">
          <div>${[1, 2].map(() => html`<div class="cart-item"><div class="skeleton skeleton-cover"></div><div><div class="skeleton skeleton-line lg w-60"></div><div class="skeleton skeleton-line w-40"></div></div></div>`)}</div>
          <div class="skeleton" style="height:280px"></div>
        </div>
      </div>
    </div>`);

  const body = main.querySelector('#cart-body');
  let data;
  try {
    data = await loadCartLines();
  } catch (err) {
    if (!ctx.isCurrent()) return;
    body.removeAttribute('aria-busy');
    mount(body, errorAlert('Der Warenkorb konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  const lines = data.lines;
  const notices = data.notices;

  const draw = () => {
    if (!lines.length) {
      mount(body, html`
        ${noticeList(notices)}
        ${emptyState({
          iconName: 'cart',
          title: 'Ihr Warenkorb ist leer',
          text: 'Stöbern Sie im Sortiment – besondere Bücher warten nicht lange.',
          actions: html`<a class="btn btn-primary" href="#/suche">Sortiment entdecken</a>`,
        })}`);
      return;
    }

    const subtotal = subtotalOf(lines);
    const ship = shippingCents(subtotal, 'standard');
    const missing = Math.max(0, FREE_SHIPPING_FROM_CENTS - subtotal);
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const pct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_FROM_CENTS) * 100));

    mount(body, html`
      ${noticeList(notices)}
      <div class="cart-layout">
        <section aria-label="Artikel im Warenkorb">
          <ul class="cart-list">
            ${lines.map((l) => {
              const st = stockInfo(l.book.stock);
              return html`
              <li class="cart-item" data-id="${l.book.id}">
                <a class="cart-item-media" href="${bookHref(l.book.id)}" tabindex="-1" aria-hidden="true">${coverHtml(l.book, { thumb: true })}</a>
                <div class="cart-item-info">
                  <h2 class="cart-item-title"><a href="${bookHref(l.book.id)}">${l.book.title}</a></h2>
                  <p class="cart-item-author">${l.book.author}</p>
                  <p class="cart-item-unit"><span class="price">${euro(l.book.priceCents)}</span> je Exemplar · <span class="stock-note ${st.cls}">${st.text}</span></p>
                </div>
                <p class="cart-item-total price" aria-label="Summe ${euro(l.book.priceCents * l.qty)}">${euro(l.book.priceCents * l.qty)}</p>
                <div class="cart-item-actions">
                  ${qtyStepper({ id: `qty-${l.book.id}`, value: l.qty, max: l.book.stock, label: `Menge für ${l.book.title}` })}
                  <button class="link-btn" type="button" data-remove>${icon('trash', { size: 16 })} Entfernen</button>
                </div>
              </li>`;
            })}
          </ul>
          <p style="margin-top:24px"><a class="section-link" href="#/suche">${icon('arrowLeft', { size: 16 })} Weiter einkaufen</a></p>
        </section>

        <aside class="summary" aria-labelledby="summary-title">
          <h2 class="summary-title" id="summary-title">Übersicht</h2>
          <dl class="summary-rows">
            <div class="summary-row"><dt>Zwischensumme (${count} ${count === 1 ? 'Artikel' : 'Artikel'})</dt><dd class="price">${euro(subtotal)}</dd></div>
            <div class="summary-row"><dt>Versand (Standard)</dt><dd class="price">${ship === 0 ? 'kostenlos' : euro(ship)}</dd></div>
          </dl>
          <div class="ship-progress">
            ${missing > 0
              ? html`<p>Noch <strong class="price">${euro(missing)}</strong> bis zum kostenlosen Versand.</p>`
              : html`<p>${icon('check', { size: 14, stroke: 2.4 })} <strong>Versandkostenfrei</strong> – ab ${euro(FREE_SHIPPING_FROM_CENTS)} liefern wir gratis.</p>`}
            <div class="ship-bar" role="progressbar" aria-label="Fortschritt bis zum kostenlosen Versand" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
          </div>
          <dl>
            <div class="summary-total"><dt>Gesamt<small>inkl. MwSt.</small></dt><dd class="price">${euro(subtotal + ship)}</dd></div>
          </dl>
          <a class="btn btn-primary btn-lg btn-block" href="#/kasse">Zur Kasse ${icon('arrowRight', { size: 18 })}</a>
          <p class="summary-note">Versandart und Zahlung wählen Sie im nächsten Schritt. Demo-Shop – es findet keine echte Zahlung statt.</p>
        </aside>
      </div>`);

    // Verhalten je Zeile
    body.querySelectorAll('.cart-item').forEach((row) => {
      const id = row.dataset.id;
      const line = lines.find((l) => l.book.id === id);
      bindQtyStepper(row.querySelector('[data-qty]'), (qty) => {
        line.qty = qty;
        cart.setQty(id, qty);
        const focusId = `qty-${id}`;
        notices.length = 0;
        draw();
        // Fokus nach dem Neuzeichnen wieder an die Mengenwahl
        document.getElementById(focusId)?.focus();
      });
      row.querySelector('[data-remove]').addEventListener('click', () => {
        const idx = lines.indexOf(line);
        lines.splice(idx, 1);
        cart.remove(id);
        notices.length = 0;
        toast(`„${line.book.title}“ wurde entfernt.`, { type: 'info' });
        draw();
        // Fokus sinnvoll weitergeben
        const next = body.querySelectorAll('[data-remove]')[Math.min(idx, lines.length - 1)];
        (next || main.querySelector('h1'))?.focus();
      });
    });
  };

  draw();
}

function noticeList(notices) {
  if (!notices.length) return '';
  return html`
    <div class="notices" role="status">
      ${notices.map((n) => html`<p class="alert">${icon('info', { size: 20 })}<span>${n}</span></p>`)}
    </div>`;
}
