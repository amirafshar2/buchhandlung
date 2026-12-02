// Admin: Bestellungen mit aufklappbaren Details und Statuswahl (PATCH).
// Storno ist endgültig: vorher bestätigen, danach Auswahl sperren.
import { api } from '../../api.js';
import { html, mount, icon, setTitle, errorAlert, emptyState, toast, confirmDialog } from '../../ui.js';
import { euro, num, formatDateTime } from '../../format.js';
import { ORDER_STATUS, STATUS_LABEL, SHIPPING, PAYMENT } from '../../constants.js';
import { adminShell, adminHead } from './layout.js';

const view = { filter: '' };
const expanded = new Set();

export async function renderAdminOrders(ctx, main) {
  setTitle('Verwaltung – Bestellungen');
  const el = adminShell(main, 'orders');
  mount(el, html`
    ${adminHead('Bestellungen', 'Neueste zuerst. Status ändern oder Details aufklappen.')}
    <div class="admin-toolbar">
      <div class="sort-control">
        <label for="ao-filter">Status:</label>
        <select class="select select-sm" id="ao-filter">
          <option value="">Alle</option>
          ${ORDER_STATUS.map((s) => html`<option value="${s}" ${view.filter === s ? html`selected` : ''}>${STATUS_LABEL[s]}</option>`)}
        </select>
      </div>
      <p class="admin-count" id="ao-count" aria-live="polite"></p>
    </div>
    <div id="ao-body" aria-busy="true"><div class="skeleton" style="height:320px"></div></div>`);

  const body = el.querySelector('#ao-body');
  const countEl = el.querySelector('#ao-count');
  let orders;
  try {
    orders = await api.orders();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    body.removeAttribute('aria-busy');
    mount(body, errorAlert('Die Bestellungen konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  const draw = () => {
    const rows = view.filter ? orders.filter((o) => o.status === view.filter) : orders;
    countEl.textContent = view.filter ? `${num(rows.length)} von ${num(orders.length)} Bestellungen` : `${num(orders.length)} Bestellungen`;

    if (!orders.length) {
      mount(body, emptyState({ iconName: 'package', title: 'Noch keine Bestellungen', text: 'Sobald jemand im Shop bestellt, erscheint die Bestellung hier.' }));
      return;
    }
    if (!rows.length) {
      mount(body, emptyState({ iconName: 'package', title: 'Keine Bestellungen mit diesem Status' }));
      return;
    }

    mount(body, html`
      <div class="table-wrap">
        <table class="table table-cards">
          <caption class="visually-hidden">Bestellungen</caption>
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">Details</span></th>
              <th scope="col">Nummer</th>
              <th scope="col">Datum</th>
              <th scope="col">Kunde</th>
              <th scope="col" class="is-num">Artikel</th>
              <th scope="col" class="is-num">Summe</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((o) => orderRows(o))}
          </tbody>
        </table>
      </div>`);
  };

  function orderRows(o) {
    const open = expanded.has(o.id);
    const detailId = `od-${o.id}`;
    const count = o.items.reduce((s, it) => s + it.qty, 0);
    const cancelled = o.status === 'storniert';
    return html`
      <tr data-id="${o.id}">
        <td class="is-primary" style="width:48px">
          <button class="icon-btn order-toggle" type="button" data-toggle="${o.id}" aria-expanded="${open}" aria-controls="${detailId}" aria-label="Details zu ${o.number} ${open ? 'zuklappen' : 'aufklappen'}">${icon('chevronDown', { size: 18 })}</button>
          <strong class="num only-mobile-inline" style="margin-left:8px">${o.number}</strong>
        </td>
        <td data-label="Nummer"><strong class="num">${o.number}</strong></td>
        <td data-label="Datum">${formatDateTime(o.createdAt)}</td>
        <td data-label="Kunde">${o.customer?.name}</td>
        <td data-label="Artikel" class="is-num">${count}</td>
        <td data-label="Summe" class="is-num"><strong>${euro(o.totalCents)}</strong></td>
        <td data-label="Status">
          <label class="visually-hidden" for="st-${o.id}">Status von ${o.number}</label>
          <select class="select select-sm status-select" id="st-${o.id}" data-status="${o.id}" ${cancelled ? html`disabled aria-describedby="st-note-${o.id}"` : ''}>
            ${ORDER_STATUS.map((s) => html`<option value="${s}" ${s === o.status ? html`selected` : ''}>${STATUS_LABEL[s]}</option>`)}
          </select>
          ${cancelled ? html`<span class="visually-hidden" id="st-note-${o.id}">Storniert – nicht mehr änderbar</span>` : ''}
        </td>
      </tr>
      <tr class="order-detail-row" id="${detailId}" ${open ? '' : html`hidden`}>
        <td colspan="7">
          <div class="order-detail">
            <div>
              <h3>Artikel</h3>
              <ul class="order-items">
                ${o.items.map((it) => html`<li><span>${it.qty} × ${it.title} <span class="muted">– ${it.author}</span></span><span class="price">${euro(it.priceCents * it.qty)}</span></li>`)}
              </ul>
              <div class="order-totals">
                <div><span>Zwischensumme</span><span class="price">${euro(o.subtotalCents)}</span></div>
                <div><span>Versand</span><span class="price">${o.shippingCents === 0 ? 'kostenlos' : euro(o.shippingCents)}</span></div>
                <div class="is-total"><span>Gesamt</span><span class="price">${euro(o.totalCents)}</span></div>
              </div>
            </div>
            <div>
              <h3>Lieferadresse</h3>
              <p>${o.customer?.name}<br>${o.customer?.street}<br>${o.customer?.zip} ${o.customer?.city}</p>
              <p><a href="mailto:${o.customer?.email}">${o.customer?.email}</a></p>
            </div>
            <div>
              <h3>Versand &amp; Zahlung</h3>
              <p>${SHIPPING[o.shipping]?.label || o.shipping}</p>
              <p>${PAYMENT[o.payment]?.label || o.payment}</p>
              ${cancelled ? html`<p style="margin-top:8px"><span class="tag">Storniert – Bestand zurückgebucht</span></p>` : ''}
            </div>
          </div>
        </td>
      </tr>`;
  }

  // Aufklappen
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-toggle]');
    if (!btn) return;
    const id = btn.dataset.toggle;
    const open = !expanded.has(id);
    if (open) expanded.add(id); else expanded.delete(id);
    btn.setAttribute('aria-expanded', String(open));
    const number = orders.find((o) => o.id === id)?.number || '';
    btn.setAttribute('aria-label', `Details zu ${number} ${open ? 'zuklappen' : 'aufklappen'}`);
    document.getElementById(`od-${id}`).hidden = !open;
  });

  // Status ändern
  body.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-status]');
    if (!sel) return;
    const order = orders.find((o) => o.id === sel.dataset.status);
    if (!order) return;
    const next = sel.value;
    const prev = order.status;

    if (next === 'storniert') {
      const ok = await confirmDialog({
        title: 'Bestellung stornieren?',
        message: `Bestellung ${order.number} wird storniert und der Bestand zurückgebucht. Das lässt sich nicht rückgängig machen.`,
        confirmLabel: 'Endgültig stornieren',
        cancelLabel: 'Nicht stornieren',
      });
      if (!ok) { sel.value = prev; return; }
    }

    sel.disabled = true;
    try {
      const updated = await api.updateOrder(order.id, next);
      Object.assign(order, updated);
      toast(`${order.number}: Status „${STATUS_LABEL[order.status] || order.status}“ gespeichert.`, { type: 'success' });
      draw();
      // Fokus zurück an die Auswahl bzw. – nach Storno gesperrt – an den Detail-Knopf
      const selNew = document.getElementById(`st-${order.id}`);
      (selNew && !selNew.disabled ? selNew : body.querySelector(`[data-toggle="${CSS.escape(order.id)}"]`))?.focus();
    } catch (err) {
      sel.value = prev;
      sel.disabled = prev === 'storniert';
      if (err.status === 401) return;
      toast(err.message, { type: 'error' });
    }
  });

  el.querySelector('#ao-filter').addEventListener('change', (e) => {
    view.filter = e.target.value;
    draw();
  });

  draw();
}
