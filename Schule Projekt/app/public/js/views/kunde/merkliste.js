// Merkliste (Story 20): gemerkte Bücher anzeigen, in den Warenkorb legen, entfernen.
import { api } from '../../api.js';
import { html, mount, icon, setTitle, toast, errorAlert, emptyState } from '../../ui.js';
import { coverHtml, stockInfo, ratingLine } from '../../components.js';
import { euro, formatDate } from '../../format.js';
import { accountShell } from './konto.js';

export async function renderMerkliste(ctx, main) {
  setTitle('Merkliste');
  const body = accountShell(main, '#/merkliste', 'Merkliste', 'Bücher, die Sie sich für später gemerkt haben.');
  mount(body, html`<div class="skeleton" style="height:240px"></div>`);
  let entries;
  try {
    entries = await api.wishlist();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Die Merkliste konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;

  const draw = () => {
    if (!entries.length) {
      mount(body, emptyState({
        iconName: 'heart', title: 'Ihre Merkliste ist leer',
        text: 'Auf jeder Buchseite können Sie ein Buch mit „Merken“ für später speichern.',
        actions: html`<a class="btn btn-primary" href="#/suche">Sortiment entdecken</a>`,
      }));
      return;
    }
    mount(body, html`
      <ul class="cart-list" aria-label="Gemerkte Bücher">
        ${entries.map(({ book, addedAt }) => {
          const st = stockInfo(book.stock);
          return html`
          <li class="cart-item">
            <a class="cart-item-media" href="#/buch/${encodeURIComponent(book.id)}" tabindex="-1" aria-hidden="true">${coverHtml(book, { thumb: true })}</a>
            <div class="cart-item-info">
              <p class="cart-item-title"><a href="#/buch/${encodeURIComponent(book.id)}">${book.title}</a></p>
              <p class="cart-item-author">${book.author}</p>
              ${ratingLine(book.rating)}
              <p class="stock-note ${st.cls}">${st.available && !st.cls ? 'Sofort lieferbar' : st.text}</p>
              <p class="hint">Gemerkt am ${formatDate(addedAt)}</p>
              <div class="cart-item-actions">
                <button class="btn btn-outline btn-sm" type="button" data-add-to-cart="${book.id}" data-stock="${book.stock}" data-title="${book.title}" ${st.available ? '' : html`disabled`}>
                  ${icon('cart', { size: 16 })} ${st.available ? 'In den Warenkorb' : 'Ausverkauft'}</button>
                <button class="link-btn" type="button" data-unwish="${book.id}">${icon('trash', { size: 16 })} Entfernen</button>
              </div>
            </div>
            <p class="cart-item-total price">${euro(book.priceCents)}</p>
          </li>`;
        })}
      </ul>`);
  };

  body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-unwish]');
    if (!btn) return;
    btn.disabled = true;
    try {
      await api.removeFromWishlist(btn.dataset.unwish);
      const removed = entries.find((x) => x.bookId === btn.dataset.unwish);
      entries = entries.filter((x) => x.bookId !== btn.dataset.unwish);
      draw();
      toast(`„${removed?.book.title || 'Buch'}“ wurde von der Merkliste entfernt.`, { type: 'success' });
      body.querySelector('[data-unwish], .empty a')?.focus();
    } catch (err) {
      btn.disabled = false;
      if (err.status !== 401) toast(err.message, { type: 'error' });
    }
  });

  draw();
}
