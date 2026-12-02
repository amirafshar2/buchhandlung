// Admin: Anfragen von Autoren prüfen – Vorstellung und Leseprobe lesen,
// „in Prüfung“ setzen, annehmen (Buch wird angelegt) oder mit Begründung ablehnen.
import { api } from '../../api.js';
import { emit } from '../../store.js';
import { html, mount, icon, setTitle, errorAlert, emptyState, toast, busy, confirmDialog, setFieldError, clearFieldErrors } from '../../ui.js';
import { euro, num, formatDate, formatDateTime, parseEuro, centsToInput, isValidIsbn } from '../../format.js';
import { REQUEST_STATUS, REQUEST_LABEL } from '../../constants.js';
import { adminShell, adminHead } from './layout.js';
import { requestTag, authorCard } from '../autor/bereich.js';

const view = { filter: 'offen' };
const expanded = new Set();
const OPEN = ['eingereicht', 'in Prüfung'];

export async function renderAdminRequests(ctx, main) {
  setTitle('Verwaltung – Autorenanfragen');
  const el = adminShell(main, 'requests');
  mount(el, html`
    ${adminHead('Autorenanfragen', 'Autorinnen und Autoren fragen, ob wir ihr Buch aufnehmen. Details aufklappen, lesen, entscheiden.')}
    <div class="admin-toolbar">
      <div class="sort-control">
        <label for="ar-filter">Anzeigen:</label>
        <select class="select select-sm" id="ar-filter">
          <option value="offen" ${view.filter === 'offen' ? html`selected` : ''}>Offene</option>
          <option value="" ${view.filter === '' ? html`selected` : ''}>Alle</option>
          ${REQUEST_STATUS.map((s) => html`<option value="${s}" ${view.filter === s ? html`selected` : ''}>${REQUEST_LABEL[s]}</option>`)}
        </select>
      </div>
      <p class="admin-count" id="ar-count" aria-live="polite"></p>
    </div>
    <div id="ar-body" aria-busy="true"><div class="skeleton" style="height:320px"></div></div>`);

  const body = el.querySelector('#ar-body');
  const countEl = el.querySelector('#ar-count');
  let list;
  let cats = [];
  try {
    [list, cats] = await Promise.all([api.requests(), api.categories().catch(() => [])]);
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    body.removeAttribute('aria-busy');
    mount(body, errorAlert('Die Anfragen konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  const matches = (r) => (view.filter === 'offen' ? OPEN.includes(r.status) : !view.filter || r.status === view.filter);

  const draw = () => {
    const rows = list.filter(matches);
    const open = list.filter((r) => OPEN.includes(r.status)).length;
    countEl.textContent = `${num(rows.length)} von ${num(list.length)} Anfragen · ${num(open)} offen`;
    if (!list.length) {
      mount(body, emptyState({ iconName: 'feather', title: 'Noch keine Anfragen', text: 'Sobald sich eine Autorin oder ein Autor vorstellt und ein Buch einreicht, erscheint die Anfrage hier.' }));
      return;
    }
    if (!rows.length) {
      mount(body, emptyState({ iconName: 'check', title: view.filter === 'offen' ? 'Alles erledigt – keine offenen Anfragen' : 'Keine Anfragen mit diesem Status' }));
      return;
    }
    mount(body, html`
      <div class="table-wrap">
        <table class="table table-cards">
          <caption class="visually-hidden">Autorenanfragen</caption>
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">Details</span></th>
              <th scope="col">Nummer</th>
              <th scope="col">Eingang</th>
              <th scope="col">Autor/in</th>
              <th scope="col">Titel</th>
              <th scope="col" class="is-num">Wunschpreis</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>${rows.map(requestRows)}</tbody>
        </table>
      </div>`);
  };

  function requestRows(r) {
    const open = expanded.has(r.id);
    const detailId = `rd-${r.id}`;
    return html`
      <tr data-id="${r.id}">
        <td class="is-primary" style="width:48px">
          <button class="icon-btn order-toggle" type="button" data-toggle="${r.id}" aria-expanded="${open}" aria-controls="${detailId}" aria-label="Details zu ${r.number} ${open ? 'zuklappen' : 'aufklappen'}">${icon('chevronDown', { size: 18 })}</button>
          <strong class="num only-mobile-inline" style="margin-left:8px">${r.number}</strong>
        </td>
        <td data-label="Nummer"><strong class="num">${r.number}</strong></td>
        <td data-label="Eingang">${formatDateTime(r.createdAt)}</td>
        <td data-label="Autor/in">${r.author?.name || '–'}</td>
        <td data-label="Titel">${r.title}<br><span class="cell-book-meta">${r.category} · ${num(r.copies)} Exemplare</span></td>
        <td data-label="Wunschpreis" class="is-num">${euro(r.priceCents)}</td>
        <td data-label="Status">${requestTag(r.status)}</td>
      </tr>
      <tr class="order-detail-row" id="${detailId}" ${open ? '' : html`hidden`}>
        <td colspan="7">
          <div class="request-detail">
            <div class="request-detail-main">
              ${r.author ? authorCard(r.author, { label: 'Vorstellung', link: false }) : ''}
              ${r.author ? html`<p class="hint">${icon('mail', { size: 15 })} <a href="mailto:${r.author.email}">${r.author.email}</a> · Autor/in seit ${formatDate(r.author.createdAt)}</p>` : ''}
              <div>
                <h3 class="review-label">Beschreibung</h3>
                <p class="pre-line">${r.description}</p>
              </div>
              ${r.sample ? html`<div><h3 class="review-label">Leseprobe</h3><blockquote class="sample">${r.sample}</blockquote></div>` : ''}
              ${r.message ? html`<div><h3 class="review-label">Nachricht an uns</h3><p class="pre-line">${r.message}</p></div>` : ''}
            </div>
            <div class="request-detail-side">${OPEN.includes(r.status) ? decisionForm(r) : decided(r)}</div>
          </div>
        </td>
      </tr>`;
  }

  function decided(r) {
    return html`
      <div class="decision">
        <p class="review-label">Entscheidung</p>
        <p>${requestTag(r.status)} <span class="muted">am ${formatDateTime(r.decidedAt || r.updatedAt)}</span></p>
        ${r.adminNote ? html`<p class="pre-line">${r.adminNote}</p>` : ''}
        ${r.book ? html`<p><a class="btn btn-outline btn-sm" href="#/admin/buch/${encodeURIComponent(r.book.id)}">${icon('edit', { size: 16 })} Buch bearbeiten</a> <a class="link-btn" href="#/buch/${encodeURIComponent(r.book.id)}">Im Shop ansehen</a></p>` : ''}
        ${r.status === 'angenommen' && !r.book ? html`<p class="muted">Das Buch wurde inzwischen gelöscht.</p>` : ''}
      </div>`;
  }

  function decisionForm(r) {
    const id = r.id;
    const known = cats.some((c) => c.name === r.category);
    return html`
      <form class="decision" data-decide="${id}" novalidate>
        <p class="review-label">Entscheiden</p>
        ${r.status === 'eingereicht' ? html`<button class="btn btn-outline btn-block" type="button" data-review="${id}">${icon('eye', { size: 17 })} In Prüfung nehmen</button>` : html`<p class="muted">In Prüfung seit ${formatDateTime(r.reviewedAt)}</p>`}
        <fieldset class="decision-book">
          <legend>Bei Annahme ins Sortiment</legend>
          <div class="field">
            <label class="label" for="dc-cat-${id}">Fach</label>
            <select class="select select-sm" id="dc-cat-${id}" name="category">
              ${known ? '' : html`<option value="${r.category}" selected>${r.category}</option>`}
              ${cats.map((c) => html`<option value="${c.name}" ${c.name === r.category ? html`selected` : ''}>${c.name}</option>`)}
            </select>
          </div>
          <div class="field">
            <label class="label" for="dc-price-${id}">Verkaufspreis</label>
            <div class="price-input"><input class="input" id="dc-price-${id}" name="price" inputmode="decimal" value="${centsToInput(r.priceCents)}"><span class="price-input-suffix">€</span></div>
          </div>
          <div class="field">
            <label class="label" for="dc-stock-${id}">Bestand</label>
            <input class="input" id="dc-stock-${id}" name="stock" type="number" min="0" step="1" value="${r.copies}">
          </div>
          <div class="field">
            <label class="label" for="dc-isbn-${id}">ISBN</label>
            <input class="input" id="dc-isbn-${id}" name="isbn" inputmode="numeric" value="${r.isbn}" placeholder="Pflicht für den Shop">
          </div>
        </fieldset>
        <div class="field">
          <label class="label" for="dc-note-${id}">Nachricht an die Autorin / den Autor</label>
          <textarea class="textarea" id="dc-note-${id}" name="note" rows="3" maxlength="2000" placeholder="Bei Ablehnung Pflicht – z. B. warum es nicht passt"></textarea>
        </div>
        <div class="decision-actions">
          <button class="btn btn-primary" type="submit" data-action="angenommen">${icon('check', { size: 17 })} Annehmen</button>
          <button class="btn btn-outline" type="submit" data-action="abgelehnt">${icon('close', { size: 17 })} Ablehnen</button>
        </div>
      </form>`;
  }

  async function save(id, data, button, okText) {
    const reset = busy(button, 'Speichern …');
    try {
      const updated = await api.decideRequest(id, data);
      const i = list.findIndex((r) => r.id === id);
      if (i >= 0) list[i] = updated;
      if (updated.status === 'angenommen') { api.invalidateCategories(); emit('categories'); }
      toast(okText(updated), { type: 'success' });
      expanded.add(id);
      draw();
      body.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
      return true;
    } catch (err) {
      reset();
      if (err.status !== 401) toast(err.message, { type: 'error' });
      return err;
    }
  }

  body.addEventListener('click', async (e) => {
    const toggle = e.target.closest('[data-toggle]');
    if (toggle) {
      const id = toggle.dataset.toggle;
      const open = !expanded.has(id);
      if (open) expanded.add(id); else expanded.delete(id);
      toggle.setAttribute('aria-expanded', String(open));
      const number = list.find((r) => r.id === id)?.number || '';
      toggle.setAttribute('aria-label', `Details zu ${number} ${open ? 'zuklappen' : 'aufklappen'}`);
      document.getElementById(`rd-${id}`).hidden = !open;
      return;
    }
    const review = e.target.closest('[data-review]');
    if (review) await save(review.dataset.review, { status: 'in Prüfung' }, review, (r) => `${r.number} ist jetzt in Prüfung – die Autorin bzw. der Autor wurde informiert.`);
  });

  body.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-decide]');
    if (!form) return;
    e.preventDefault();
    const action = e.submitter?.dataset.action;
    const id = form.dataset.decide;
    const r = list.find((x) => x.id === id);
    clearFieldErrors(form);
    const note = form.elements.note.value.trim();

    if (action === 'abgelehnt') {
      if (note.length < 5) { setFieldError(form, 'note', 'Bitte kurz begründen – die Nachricht geht an die Autorin bzw. den Autor.'); form.elements.note.focus(); return; }
      const ok = await confirmDialog({ title: 'Anfrage ablehnen?', message: `„${r.title}“ von ${r.author?.name || 'unbekannt'} wird abgelehnt. Die Entscheidung ist endgültig.`, confirmLabel: 'Ablehnen', cancelLabel: 'Abbrechen' });
      if (!ok) return;
      await save(id, { status: 'abgelehnt', note }, e.submitter, (x) => `${x.number} abgelehnt – E-Mail ist verschickt.`);
      return;
    }

    // Annehmen: Buchdaten prüfen
    const errors = {};
    const price = parseEuro(form.elements.price.value);
    const stock = Number(form.elements.stock.value);
    const isbn = form.elements.isbn.value.trim();
    if (!price.ok) errors.price = price.error;
    if (!Number.isInteger(stock) || stock < 0) errors.stock = 'Bitte eine ganze Zahl ab 0 angeben.';
    if (!isbn) errors.isbn = 'Für den Shop wird eine ISBN gebraucht.';
    else if (!isValidIsbn(isbn)) errors.isbn = 'Ungültige ISBN (Prüfziffer stimmt nicht).';
    for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
    if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    const ok = await confirmDialog({ title: 'Buch ins Sortiment aufnehmen?', message: `„${r.title}“ erscheint sofort im Shop – für ${euro(price.cents)}, ${stock} Exemplare.`, confirmLabel: 'Annehmen', cancelLabel: 'Abbrechen', iconName: 'books' });
    if (!ok) return;
    const res = await save(id, { status: 'angenommen', note, book: { category: form.elements.category.value, priceCents: price.cents, stock, isbn } },
      e.submitter, (x) => `„${x.title}“ ist jetzt im Shop.`);
    if (res instanceof Error && res.fields) for (const [k, m] of Object.entries(res.fields)) setFieldError(form, k === 'priceCents' ? 'price' : k, m);
  });

  el.querySelector('#ar-filter').addEventListener('change', (e) => {
    view.filter = e.target.value;
    draw();
  });

  draw();
}
