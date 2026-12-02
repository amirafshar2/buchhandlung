// Gemeinsames Gerüst des Admin-Bereichs: eigene Navigation + Inhaltsbereich.
import { html, mount, icon } from '../../ui.js';

const NAV = [
  { key: 'overview', href: '#/admin', label: 'Übersicht', icon: 'dashboard' },
  { key: 'books', href: '#/admin/buecher', label: 'Bücher', icon: 'books' },
  { key: 'new', href: '#/admin/buch/neu', label: 'Neues Buch', icon: 'plus' },
  { key: 'orders', href: '#/admin/bestellungen', label: 'Bestellungen', icon: 'package' },
  { key: 'requests', href: '#/admin/anfragen', label: 'Autorenanfragen', icon: 'feather' },
  { key: 'shop', href: '#/', label: 'Zum Shop', icon: 'store' },
];

/**
 * Gerüst einsetzen und das Inhalts-Element zurückgeben.
 * @param {HTMLElement} main
 * @param {string} active Schlüssel des aktiven Menüpunkts
 */
export function adminShell(main, active) {
  mount(main, html`
    <div class="admin">
      <aside class="admin-side">
        <p class="admin-side-title">Verwaltung</p>
        <nav aria-label="Verwaltung">
          <ul class="admin-nav">
            ${NAV.map((n) => html`
              <li><a href="${n.href}" ${n.key === active ? html`aria-current="page"` : ''}>${icon(n.icon, { size: 18 })}<span>${n.label}</span></a></li>`)}
          </ul>
        </nav>
      </aside>
      <div class="admin-main" id="admin-main"></div>
    </div>`);
  return main.querySelector('#admin-main');
}

/** Kopfzeile einer Admin-Seite */
export function adminHead(title, sub = '', actions = '') {
  return html`
    <header class="admin-head">
      <div>
        <h1 class="admin-title" tabindex="-1">${title}</h1>
        ${sub ? html`<p class="admin-sub">${sub}</p>` : ''}
      </div>
      ${actions ? html`<div class="admin-head-actions">${actions}</div>` : ''}
    </header>`;
}
