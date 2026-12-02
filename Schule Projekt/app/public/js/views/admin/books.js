// Admin: Bücher-Tabelle mit Suche, Sortierung, Bearbeiten und Löschen.
import { api } from '../../api.js';
import { emit } from '../../store.js';
import { html, mount, icon, setTitle, errorAlert, emptyState, toast, confirmDialog, debounce } from '../../ui.js';
import { coverHtml } from '../../components.js';
import { euro, num } from '../../format.js';
import { adminShell, adminHead } from './layout.js';

const COLLATOR = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

const COLUMNS = [
  { key: 'title', label: 'Buch' },
  { key: 'category', label: 'Fach' },
  { key: 'isbn', label: 'ISBN' },
  { key: 'priceCents', label: 'Preis', num: true },
  { key: 'stock', label: 'Bestand', num: true },
];

// Sortierung/Suche bleiben beim Zurückkehren erhalten
const view = { q: '', sortKey: 'title', dir: 1 };

/** Groß/klein und Umlaute für die Suche angleichen */
function norm(s) {
  return String(s ?? '').toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
}

export async function renderAdminBooks(ctx, main) {
  setTitle('Verwaltung – Bücher');
  const el = adminShell(main, 'books');
  mount(el, html`
    ${adminHead('Bücher', 'Sortiment pflegen, Bestände prüfen.', html`<a class="btn btn-primary" href="#/admin/buch/neu">${icon('plus', { size: 18 })} Neues Buch</a>`)}
    <div class="admin-toolbar">
      <div class="admin-search">
        ${icon('search', { size: 18 })}
        <label class="visually-hidden" for="ab-q">Bücher durchsuchen</label>
        <input class="input" id="ab-q" type="search" placeholder="Titel, Autor, ISBN oder Fach" value="${view.q}" autocomplete="off">
      </div>
      <p class="admin-count" id="ab-count" aria-live="polite"></p>
    </div>
    <div id="ab-body" aria-busy="true"><div class="skeleton" style="height:320px"></div></div>`);

  const body = el.querySelector('#ab-body');
  const countEl = el.querySelector('#ab-count');
  let books;
  try {
    books = await api.allBooks({ sort: 'title' });
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    body.removeAttribute('aria-busy');
    mount(body, errorAlert('Die Bücher konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  const draw = () => {
    const q = norm(view.q.trim());
    const rows = books
      .filter((b) => !q || q.split(/\s+/).every((w) => norm(`${b.title} ${b.author} ${b.isbn} ${b.category}`).includes(w)))
      .sort((a, b) => {
        const k = view.sortKey;
        const r = typeof a[k] === 'number' ? a[k] - b[k] : COLLATOR.compare(a[k] || '', b[k] || '');
        return r * view.dir;
      });

    countEl.textContent = view.q ? `${num(rows.length)} von ${num(books.length)} Büchern` : `${num(books.length)} Bücher`;

    if (!books.length) {
      mount(body, emptyState({
        iconName: 'books', title: 'Noch keine Bücher',
        text: 'Legen Sie das erste Buch des Sortiments an.',
        actions: html`<a class="btn btn-primary" href="#/admin/buch/neu">Neues Buch anlegen</a>`,
      }));
      return;
    }
    if (!rows.length) {
      mount(body, emptyState({ iconName: 'search', title: 'Keine Treffer', text: `Kein Buch passt zu „${view.q}“.` }));
      return;
    }

    mount(body, html`
      <div class="table-wrap">
        <table class="table table-cards">
          <caption class="visually-hidden">Bücher im Sortiment, sortierbar</caption>
          <thead>
            <tr>
              ${COLUMNS.map((c) => html`
                <th scope="col" class="${c.num ? 'is-num' : ''}" ${view.sortKey === c.key ? html`aria-sort="${view.dir === 1 ? 'ascending' : 'descending'}"` : ''}>
                  <button class="sort-btn" type="button" data-sort="${c.key}">${c.label}${icon('chevronDown', { size: 14, stroke: 2.2 })}</button>
                </th>`)}
              <th scope="col" class="is-actions"><span class="visually-hidden">Aktionen</span></th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((b) => html`
              <tr class="${b.stock <= 2 ? 'row-low' : ''}" data-id="${b.id}">
                <td class="is-primary"><div class="cell-book">${coverHtml(b, { thumb: true })}<div><p class="cell-book-title">${b.title}</p><p class="cell-book-meta">${b.author}</p></div></div></td>
                <td data-label="Fach">${b.category}</td>
                <td data-label="ISBN" class="num">${b.isbn}</td>
                <td data-label="Preis" class="is-num">${euro(b.priceCents)}</td>
                <td data-label="Bestand" class="is-num">${b.stock === 0
                  ? html`<span class="tag tag-solid">Ausverkauft</span>`
                  : b.stock <= 2 ? html`<strong>${b.stock}</strong> <span class="tag">niedrig</span>` : num(b.stock)}</td>
                <td class="is-actions">
                  <span class="cell-actions">
                    <a class="icon-btn" href="#/admin/buch/${encodeURIComponent(b.id)}" aria-label="„${b.title}“ bearbeiten" title="Bearbeiten">${icon('edit', { size: 18 })}</a>
                    <button class="icon-btn" type="button" data-delete="${b.id}" aria-label="„${b.title}“ löschen" title="Löschen">${icon('trash', { size: 18 })}</button>
                  </span>
                </td>
              </tr>`)}
          </tbody>
        </table>
      </div>`);
  };

  // Sortieren per Klick auf den Spaltenkopf
  body.addEventListener('click', async (e) => {
    const sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      const key = sortBtn.dataset.sort;
      view.dir = view.sortKey === key ? -view.dir : 1;
      view.sortKey = key;
      draw();
      body.querySelector(`[data-sort="${CSS.escape(key)}"]`)?.focus();
      return;
    }
    const delBtn = e.target.closest('[data-delete]');
    if (delBtn) {
      const book = books.find((b) => b.id === delBtn.dataset.delete);
      if (!book) return;
      const ok = await confirmDialog({
        title: 'Buch löschen?',
        message: `„${book.title}“ von ${book.author} wird endgültig aus dem Sortiment entfernt. Bestehende Bestellungen bleiben erhalten.`,
        confirmLabel: 'Endgültig löschen',
        iconName: 'trash',
      });
      if (!ok) return;
      try {
        await api.deleteBook(book.id);
        books = books.filter((b) => b.id !== book.id);
        api.invalidateCategories();
        emit('categories');
        toast(`„${book.title}“ wurde gelöscht.`, { type: 'success' });
        draw();
        el.querySelector('#ab-q').focus();
      } catch (err) {
        if (err.status === 401) return;
        toast(err.message, { type: 'error' });
      }
    }
  });

  el.querySelector('#ab-q').addEventListener('input', debounce((e) => {
    view.q = e.target.value;
    draw();
  }, 150));

  draw();
}
