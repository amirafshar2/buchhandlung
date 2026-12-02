// Admin-Übersicht: Kennzahlen aus /api/stats, niedriger Bestand, letzte Bestellungen.
import { api } from '../../api.js';
import { html, mount, icon, setTitle, errorAlert } from '../../ui.js';
import { coverHtml } from '../../components.js';
import { euro, num, formatDateTime } from '../../format.js';
import { STATUS_LABEL } from '../../constants.js';
import { adminShell, adminHead } from './layout.js';

export async function renderAdminOverview(ctx, main) {
  setTitle('Verwaltung – Übersicht');
  const el = adminShell(main, 'overview');
  mount(el, html`
    ${adminHead('Übersicht', 'Kennzahlen des Shops auf einen Blick.', html`<a class="btn btn-primary" href="#/admin/buch/neu">${icon('plus', { size: 18 })} Neues Buch</a>`)}
    <div id="ov-body" aria-busy="true">
      <div class="stat-grid">${[1, 2, 3, 4].map(() => html`<div class="stat"><div class="skeleton skeleton-line w-40"></div><div class="skeleton skeleton-line lg w-60" style="height:36px"></div></div>`)}</div>
      <div class="skeleton" style="height:240px"></div>
    </div>`);

  const body = el.querySelector('#ov-body');
  const [statsRes, ordersRes] = await Promise.allSettled([api.stats(), api.orders()]);
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  if (statsRes.status === 'rejected') {
    if (statsRes.reason?.status === 401) return; // Weiterleitung zum Login läuft
    mount(body, errorAlert('Die Kennzahlen konnten nicht geladen werden.', statsRes.reason?.message));
    return;
  }
  const s = statsRes.value;
  const orders = ordersRes.status === 'fulfilled' ? ordersRes.value.slice(0, 5) : [];

  mount(body, html`
    <dl class="stat-grid">
      <div class="stat"><dt class="stat-label">Umsatz</dt><dd class="stat-value">${euro(s.revenueCents)}</dd></div>
      <div class="stat"><dt class="stat-label">Bestellungen</dt><dd class="stat-value">${num(s.orders)}</dd></div>
      <div class="stat"><dt class="stat-label">Bücher</dt><dd class="stat-value">${num(s.books)}</dd></div>
      <div class="stat"><dt class="stat-label">Exemplare auf Lager</dt><dd class="stat-value">${num(s.stockTotal)}</dd></div>
    </dl>
    ${s.openRequests ? html`
      <a class="notice-link" href="#/admin/anfragen">${icon('feather', { size: 20 })}<span><strong>${s.openRequests === 1 ? '1 offene Autorenanfrage' : `${num(s.openRequests)} offene Autorenanfragen`}</strong> – Autorinnen und Autoren warten auf eine Antwort.</span>${icon('arrowRight', { size: 18 })}</a>` : ''}

    <div class="panel-grid">
      <section class="panel" aria-labelledby="low-title">
        <div class="panel-head">
          <h2 class="panel-title" id="low-title">Niedriger Bestand <span class="muted">(≤ 2)</span></h2>
          <a class="link-btn" href="#/admin/buecher">Alle Bücher</a>
        </div>
        <div class="panel-body">
          ${s.lowStock?.length ? html`
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th scope="col">Buch</th><th scope="col" class="is-num">Bestand</th><th scope="col" class="is-actions"><span class="visually-hidden">Aktion</span></th></tr></thead>
                <tbody>
                  ${s.lowStock.map((b) => html`
                    <tr>
                      <td><div class="cell-book">${coverHtml(b, { thumb: true })}<div><p class="cell-book-title">${b.title}</p><p class="cell-book-meta">${b.author}</p></div></div></td>
                      <td class="is-num">${b.stock === 0 ? html`<span class="tag tag-solid">Ausverkauft</span>` : html`<strong>${b.stock}</strong>`}</td>
                      <td class="is-actions"><a class="btn btn-outline btn-sm" href="#/admin/buch/${encodeURIComponent(b.id)}" aria-label="${b.title} bearbeiten">Bearbeiten</a></td>
                    </tr>`)}
                </tbody>
              </table>
            </div>` : html`<p class="panel-empty">${icon('check', { size: 16 })} Alle Bücher sind ausreichend vorrätig.</p>`}
        </div>
      </section>

      <section class="panel" aria-labelledby="recent-title">
        <div class="panel-head">
          <h2 class="panel-title" id="recent-title">Neueste Bestellungen</h2>
          <a class="link-btn" href="#/admin/bestellungen">Alle Bestellungen</a>
        </div>
        <div class="panel-body">
          ${orders.length ? html`
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th scope="col">Nummer</th><th scope="col">Status</th><th scope="col" class="is-num">Summe</th></tr></thead>
                <tbody>
                  ${orders.map((o) => html`
                    <tr>
                      <td><strong class="num">${o.number}</strong><br><span class="cell-book-meta">${o.customer?.name} · ${formatDateTime(o.createdAt)}</span></td>
                      <td><span class="tag ${o.status === 'storniert' ? 'tag-muted' : o.status === 'eingegangen' ? 'tag-solid' : ''}">${STATUS_LABEL[o.status] || o.status}</span></td>
                      <td class="is-num">${euro(o.totalCents)}</td>
                    </tr>`)}
                </tbody>
              </table>
            </div>` : html`<p class="panel-empty">${ordersRes.status === 'rejected' ? 'Bestellungen konnten nicht geladen werden.' : 'Noch keine Bestellungen eingegangen.'}</p>`}
        </div>
      </section>
    </div>`);
}
