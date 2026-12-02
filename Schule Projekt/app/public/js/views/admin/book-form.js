// Admin: Buch anlegen oder bearbeiten – inkl. Cover-Upload mit Vorschau.
import { api } from '../../api.js';
import { navigate } from '../../router.js';
import { emit } from '../../store.js';
import {
  html, mount, icon, setTitle, errorAlert, emptyState, toast, busy,
  setFieldError, clearFieldErrors, debounce,
} from '../../ui.js';
import { coverHtml } from '../../components.js';
import { parseEuro, centsToInput, isValidIsbn } from '../../format.js';
import { adminShell, adminHead } from './layout.js';

const MAX_UPLOAD = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const OWN_CATEGORY = '__eigenes__';

export async function renderAdminBookForm(ctx, main) {
  const id = ctx.params.id; // undefined bei „neu"
  const isNew = !id;
  setTitle(isNew ? 'Verwaltung – Neues Buch' : 'Verwaltung – Buch bearbeiten');
  const el = adminShell(main, isNew ? 'new' : 'books');
  mount(el, html`
    ${adminHead(isNew ? 'Neues Buch' : 'Buch bearbeiten', isNew ? 'Ein neues Buch ins Sortiment aufnehmen.' : 'Angaben ändern und speichern.')}
    <div id="bf-body" aria-busy="true"><div class="skeleton" style="height:480px"></div></div>`);
  const body = el.querySelector('#bf-body');

  // Buch (beim Bearbeiten) und Fächer laden
  let book = { title: '', author: '', category: '', isbn: '', priceCents: 0, description: '', stock: 1, cover: '' };
  let categories = [];
  try {
    const [b, cats] = await Promise.all([
      isNew ? null : api.book(id),
      api.categories({ fresh: true }).catch(() => []),
    ]);
    if (b) book = b;
    categories = cats.map((c) => c.name);
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    body.removeAttribute('aria-busy');
    mount(body, err.status === 404
      ? emptyState({ iconName: 'book', title: 'Buch nicht gefunden', text: 'Es wurde vermutlich gelöscht.', actions: html`<a class="btn btn-primary" href="#/admin/buecher">Zur Bücherliste</a>` })
      : errorAlert('Das Buch konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  body.removeAttribute('aria-busy');

  if (!isNew) {
    el.querySelector('.admin-sub').textContent = `„${book.title}“ – zuletzt geändert ${new Date(book.updatedAt || book.createdAt).toLocaleString('de-DE')}`;
  }

  const knownCategory = categories.includes(book.category);
  if (book.category && !knownCategory) categories.push(book.category);
  categories.sort((a, b) => a.localeCompare(b, 'de'));

  let cover = book.cover || '';

  mount(body, html`
    <form class="book-form" id="book-form" novalidate>
      <div class="form-card">
        <h2 class="form-card-title">Angaben</h2>
        <div id="bf-error"></div>
        <div class="form-grid">
          <div class="field col-6">
            <label class="label" for="bf-title">Titel</label>
            <input class="input" id="bf-title" name="title" maxlength="200" required aria-required="true" value="${book.title}">
          </div>
          <div class="field col-6">
            <label class="label" for="bf-author">Autor/in</label>
            <input class="input" id="bf-author" name="author" maxlength="200" required aria-required="true" value="${book.author}">
          </div>
          <div class="field col-3">
            <label class="label" for="bf-category">Fach</label>
            <select class="select" id="bf-category" name="category" required aria-required="true">
              <option value="" ${!book.category ? html`selected` : ''} disabled>Bitte wählen …</option>
              ${categories.map((c) => html`<option value="${c}" ${c === book.category ? html`selected` : ''}>${c}</option>`)}
              <option value="${OWN_CATEGORY}">Eigenes Fach …</option>
            </select>
          </div>
          <div class="field col-3" id="bf-own-wrap" hidden>
            <label class="label" for="bf-own">Neues Fach</label>
            <input class="input" id="bf-own" name="ownCategory" maxlength="200" placeholder="z. B. Musik">
          </div>
          <div class="field col-3">
            <label class="label" for="bf-isbn">ISBN</label>
            <input class="input num" id="bf-isbn" name="isbn" required aria-required="true" inputmode="text" autocomplete="off" value="${book.isbn}" aria-describedby="bf-isbn-hint">
            <p class="hint" id="bf-isbn-hint">ISBN-10 oder ISBN-13, Bindestriche erlaubt.</p>
          </div>
          <div class="field col-3">
            <label class="label" for="bf-price">Preis</label>
            <div class="price-input field-control">
              <input class="input" id="bf-price" name="price" inputmode="decimal" required aria-required="true" autocomplete="off" placeholder="24,90" value="${isNew ? '' : centsToInput(book.priceCents)}">
              <span class="price-input-suffix" aria-hidden="true">€</span>
            </div>
          </div>
          <div class="field col-3">
            <label class="label" for="bf-stock">Bestand</label>
            <input class="input num" id="bf-stock" name="stock" type="number" min="0" step="1" inputmode="numeric" required aria-required="true" value="${book.stock}">
          </div>
          <div class="field col-6">
            <label class="label" for="bf-desc">Beschreibung <span class="optional">(optional)</span></label>
            <textarea class="textarea" id="bf-desc" name="description" maxlength="5000" aria-describedby="bf-desc-count">${book.description}</textarea>
            <p class="hint" id="bf-desc-count" aria-live="polite"></p>
          </div>
        </div>
      </div>

      <aside class="form-card cover-editor" aria-labelledby="cover-title">
        <h2 class="form-card-title" id="cover-title">Coverbild</h2>
        <div id="cover-preview"></div>
        <p class="cover-status" id="cover-status" role="status"></p>
        <div class="cover-editor-actions">
          <input class="file-input" type="file" id="bf-file" accept="image/jpeg,image/png,image/webp">
          <label class="btn btn-outline btn-sm" for="bf-file">${icon('upload', { size: 16 })} <span id="file-label">${cover ? 'Bild ersetzen' : 'Bild wählen'}</span></label>
          <button class="btn btn-ghost btn-sm" type="button" id="bf-remove-cover" ${cover ? '' : html`hidden`}>${icon('trash', { size: 16 })} Entfernen</button>
        </div>
        <p class="hint">JPEG, PNG oder WebP, höchstens 5 MB. Ohne Bild wird ein typografischer Buchdeckel erzeugt.</p>
      </aside>

      <div class="form-footer">
        <a class="btn btn-ghost" href="#/admin/buecher">Abbrechen</a>
        <button class="btn btn-primary btn-lg" type="submit">${isNew ? 'Buch anlegen' : 'Änderungen speichern'}</button>
      </div>
    </form>`);

  const form = body.querySelector('#book-form');
  const preview = form.querySelector('#cover-preview');
  const statusEl = form.querySelector('#cover-status');
  const fileInput = form.querySelector('#bf-file');
  const removeBtn = form.querySelector('#bf-remove-cover');
  const select = form.querySelector('#bf-category');
  const ownWrap = form.querySelector('#bf-own-wrap');
  const desc = form.querySelector('#bf-desc');
  const descCount = form.querySelector('#bf-desc-count');

  // Live-Vorschau: Ersatzcover übernimmt Titel/Autor/Fach während der Eingabe
  const currentCategory = () => (select.value === OWN_CATEGORY ? form.elements.ownCategory.value.trim() : select.value);
  const drawPreview = (src = cover) => {
    mount(preview, coverHtml({
      id: book.id || 'neu',
      title: form.elements.title.value.trim() || 'Titel des Buches',
      author: form.elements.author.value.trim() || 'Autor/in',
      category: currentCategory() || 'Fach',
      cover: src,
    }, { alt: 'Vorschau des Covers' }));
  };
  drawPreview();
  const lazyPreview = debounce(() => { if (!fileInput.dataset.busy) drawPreview(); }, 150);
  ['title', 'author', 'ownCategory'].forEach((n) => form.elements[n].addEventListener('input', lazyPreview));

  const updateCount = () => { descCount.textContent = `${desc.value.length} / 5000 Zeichen`; };
  desc.addEventListener('input', updateCount);
  updateCount();

  select.addEventListener('change', () => {
    const own = select.value === OWN_CATEGORY;
    ownWrap.hidden = !own;
    if (own) form.elements.ownCategory.focus();
    drawPreview();
  });

  // --- Cover-Upload -------------------------------------------------------
  const setStatus = (text, kind = '') => {
    mount(statusEl, text ? html`${kind === 'busy' ? html`<span class="spinner" aria-hidden="true"></span>` : kind === 'error' ? icon('alert', { size: 16, stroke: 2.2 }) : icon('check', { size: 16, stroke: 2.2 })}<span>${text}</span>` : '');
  };

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ''; // gleiche Datei erneut wählbar
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setStatus('Nur JPEG, PNG oder WebP erlaubt.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD) {
      setStatus('Die Datei ist größer als 5 MB.', 'error');
      return;
    }
    let dataUrl;
    try {
      dataUrl = await readAsDataUrl(file);
    } catch {
      setStatus('Die Datei konnte nicht gelesen werden.', 'error');
      return;
    }
    // Sofortige Vorschau aus der lokalen Datei, dann hochladen
    fileInput.dataset.busy = '1';
    drawPreview(dataUrl);
    setStatus('Wird hochgeladen …', 'busy');
    try {
      const res = await api.upload(file.name, dataUrl);
      cover = res.url;
      setStatus('Bild hochgeladen – wird beim Speichern übernommen.');
      removeBtn.hidden = false;
      form.querySelector('#file-label').textContent = 'Bild ersetzen';
    } catch (err) {
      if (err.status === 401) return;
      setStatus(err.message, 'error');
    } finally {
      delete fileInput.dataset.busy;
      drawPreview();
    }
  });

  removeBtn.addEventListener('click', () => {
    cover = '';
    removeBtn.hidden = true;
    form.querySelector('#file-label').textContent = 'Bild wählen';
    setStatus('Bild entfernt – wird beim Speichern übernommen.');
    drawPreview();
    fileInput.focus();
  });

  // --- Speichern ------------------------------------------------------------
  // Serverfelder auf Formularfelder abbilden
  const FIELD_MAP = { priceCents: 'price', category: 'category', cover: null };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    form.querySelector('#bf-error').innerHTML = '';

    const v = (n) => String(form.elements[n].value ?? '').trim();
    const errors = {};
    const category = currentCategory();
    const price = parseEuro(v('price'));
    const stockRaw = v('stock');
    const stock = Number(stockRaw);

    if (!v('title')) errors.title = 'Bitte einen Titel angeben.';
    if (!v('author')) errors.author = 'Bitte Autor oder Autorin angeben.';
    if (!category) {
      if (select.value === OWN_CATEGORY) errors.ownCategory = 'Bitte das neue Fach benennen.';
      else errors.category = 'Bitte ein Fach wählen.';
    }
    if (!v('isbn')) errors.isbn = 'Bitte eine ISBN angeben.';
    else if (!isValidIsbn(v('isbn'))) errors.isbn = 'Diese ISBN ist ungültig (Prüfziffer stimmt nicht).';
    if (!price.ok) errors.price = price.error;
    if (stockRaw === '' || !Number.isInteger(stock) || stock < 0) errors.stock = 'Bitte eine ganze Zahl ab 0 angeben.';

    if (Object.keys(errors).length) {
      showErrors(errors);
      return;
    }

    const payload = {
      title: v('title'),
      author: v('author'),
      category,
      isbn: v('isbn'),
      priceCents: price.cents,
      description: String(form.elements.description.value || '').trim(),
      stock,
      cover,
    };

    const reset = busy(form.querySelector('[type="submit"]'), 'Wird gespeichert …');
    try {
      const saved = isNew ? await api.createBook(payload) : await api.updateBook(id, payload);
      api.invalidateCategories();
      emit('categories');
      toast(isNew ? `„${saved.title}“ wurde angelegt.` : `„${saved.title}“ wurde gespeichert.`, {
        type: 'success',
        action: { label: 'Im Shop ansehen', href: `#/buch/${encodeURIComponent(saved.id)}` },
      });
      navigate('/admin/buecher');
    } catch (err) {
      reset();
      if (err.status === 401) return;
      const mapped = {};
      for (const [k, m] of Object.entries(err.fields || {})) {
        const name = k in FIELD_MAP ? FIELD_MAP[k] : k;
        if (name && form.elements[name]) mapped[name === 'category' && select.value === OWN_CATEGORY ? 'ownCategory' : name] = m;
        else mapped._other = [mapped._other, m].filter(Boolean).join(' ');
      }
      const other = mapped._other;
      delete mapped._other;
      if (Object.keys(mapped).length) showErrors(mapped, err.message);
      else mount(form.querySelector('#bf-error'), errorAlert('Speichern fehlgeschlagen', other || err.message));
      if (!Object.keys(mapped).length) form.querySelector('#bf-error').scrollIntoView({ block: 'nearest' });
    }
  });

  function showErrors(errors, title = 'Bitte prüfen Sie die markierten Felder.') {
    for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
    mount(form.querySelector('#bf-error'), errorAlert(title, `${Object.keys(errors).length} ${Object.keys(errors).length === 1 ? 'Feld ist' : 'Felder sind'} nicht korrekt ausgefüllt.`));
    form.querySelector('[aria-invalid="true"]')?.focus();
  }
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
