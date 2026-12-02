// Autorenbereich: eingereichte Anfragen mit Status, neue Anfrage, eigene Vorstellung (Profil).
import { api } from '../../api.js';
import { navigate } from '../../router.js';
import { getAuthor, setAuthor } from '../../store.js';
import { html, mount, icon, setTitle, toast, busy, setFieldError, clearFieldErrors, errorAlert, emptyState, confirmDialog } from '../../ui.js';
import { euro, num, formatDate, formatDateTime, parseEuro, isValidIsbn } from '../../format.js';
import { REQUEST_LABEL } from '../../constants.js';
import { breadcrumbs } from '../../components.js';
import { profileFields, readProfile, checkAuthorProfile } from './anmeldung.js';

const NAV = [
  { href: '#/autor', label: 'Meine Anfragen', icon: 'feather' },
  { href: '#/autor/anfrage/neu', label: 'Neue Anfrage', icon: 'plus' },
  { href: '#/autor/profil', label: 'Meine Vorstellung', icon: 'user' },
];

const OPEN = ['eingereicht', 'in Prüfung'];

export function authorShell(main, active, title, sub = '') {
  mount(main, html`
    <div class="container page">
      ${breadcrumbs([{ label: 'Startseite', href: '#/' }, { label: 'Autorenbereich', href: '#/autor' }, ...(active === '#/autor' && title === 'Meine Anfragen' ? [] : [{ label: title }])])}
      <header class="page-head">
        <p class="kicker">Autorenbereich</p>
        <h1 class="page-title" tabindex="-1">${title}</h1>
        ${sub ? html`<p class="page-sub">${sub}</p>` : ''}
      </header>
      <nav class="account-tabs" aria-label="Autorenbereich">
        ${NAV.map((n) => html`<a href="${n.href}" ${n.href === active ? html`aria-current="page"` : ''}>${icon(n.icon, { size: 17 })}<span>${n.label}</span></a>`)}
      </nav>
      <div id="acc-body"></div>
    </div>`);
  return main.querySelector('#acc-body');
}

export const requestTag = (status) => html`<span class="tag ${status === 'angenommen' ? 'tag-solid' : status === 'abgelehnt' || status === 'zurückgezogen' ? 'tag-muted' : ''}">${REQUEST_LABEL[status] || status}</span>`;

// ---------------------------------------------------------------------------
// Meine Anfragen
// ---------------------------------------------------------------------------
export async function renderAutorUebersicht(ctx, main) {
  setTitle('Autorenbereich');
  const a = getAuthor();
  const body = authorShell(main, '#/autor', 'Meine Anfragen', a ? `Angemeldet als ${a.name} · ${a.email}` : '');
  mount(body, html`<div class="skeleton" style="height:240px"></div>`);
  let list;
  try {
    list = await api.myRequests();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Ihre Anfragen konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;

  const count = (pred) => list.filter(pred).length;
  const stats = html`
    <dl class="stat-grid author-stats">
      <div class="stat"><dt class="stat-label">Anfragen</dt><dd class="stat-value">${num(list.length)}</dd></div>
      <div class="stat"><dt class="stat-label">Offen</dt><dd class="stat-value">${num(count((r) => OPEN.includes(r.status)))}</dd></div>
      <div class="stat"><dt class="stat-label">Angenommen</dt><dd class="stat-value">${num(count((r) => r.status === 'angenommen'))}</dd></div>
      <div class="stat"><dt class="stat-label">Abgelehnt</dt><dd class="stat-value">${num(count((r) => r.status === 'abgelehnt'))}</dd></div>
    </dl>`;

  if (!list.length) {
    mount(body, html`${stats}${emptyState({
      iconName: 'feather', title: 'Noch keine Anfrage eingereicht',
      text: 'Erzählen Sie uns von Ihrem Buch – wir lesen jede Einsendung selbst.',
      actions: html`<a class="btn btn-primary" href="#/autor/anfrage/neu">${icon('plus', { size: 18 })} Buch einreichen</a>`,
    })}`);
    return;
  }
  mount(body, html`
    ${stats}
    <div class="section-head" style="margin-top:8px">
      <h2 class="section-title">Eingereichte Bücher</h2>
      <a class="btn btn-primary btn-sm" href="#/autor/anfrage/neu">${icon('plus', { size: 16 })} Neue Anfrage</a>
    </div>
    <div class="table-wrap">
      <table class="table table-cards">
        <caption class="visually-hidden">Meine Anfragen</caption>
        <thead><tr>
          <th scope="col">Nummer</th><th scope="col">Titel</th><th scope="col">Eingereicht</th>
          <th scope="col" class="is-num">Wunschpreis</th><th scope="col">Status</th><th scope="col">Im Shop</th>
        </tr></thead>
        <tbody>
          ${list.map((r) => html`
            <tr>
              <td data-label="Nummer" class="is-primary"><a class="num" href="#/autor/anfrage/${encodeURIComponent(r.number)}"><strong>${r.number}</strong></a></td>
              <td data-label="Titel">${r.title}<br><span class="cell-book-meta">${r.category}</span></td>
              <td data-label="Eingereicht">${formatDate(r.createdAt)}</td>
              <td data-label="Wunschpreis" class="is-num">${euro(r.priceCents)}</td>
              <td data-label="Status">${requestTag(r.status)}</td>
              <td data-label="Im Shop">${r.book ? html`<a href="#/buch/${encodeURIComponent(r.book.id)}">Zum Buch</a>` : '–'}</td>
            </tr>`)}
        </tbody>
      </table>
    </div>`);
}

// ---------------------------------------------------------------------------
// Eine Anfrage mit Statusleiste
// ---------------------------------------------------------------------------
export async function renderAutorAnfrage(ctx, main) {
  const number = ctx.params.nummer;
  setTitle(`Anfrage ${number}`);
  const body = authorShell(main, '#/autor', `Anfrage ${number}`);
  mount(body, html`<div class="skeleton" style="height:320px"></div>`);
  let r;
  try {
    r = await api.myRequest(number);
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Diese Anfrage konnte nicht geladen werden.', err.message, html`<p><a href="#/autor">Zu meinen Anfragen</a></p>`));
    return;
  }
  if (!ctx.isCurrent()) return;

  const draw = () => mount(body, html`
    <section class="tracking-card" aria-labelledby="rq-title">
      <div class="tracking-head">
        <div>
          <h2 class="section-title" id="rq-title">${r.title}</h2>
          <p class="muted">${r.category} · eingereicht am ${formatDateTime(r.createdAt)}</p>
        </div>
        <div class="tracking-eta">
          <p class="muted">Status</p>
          <p class="tracking-eta-date">${REQUEST_LABEL[r.status] || r.status}</p>
        </div>
      </div>
      <ol class="tracking" aria-label="Stand der Anfrage">
        ${r.timeline.map((t) => html`
          <li class="tracking-step ${t.done ? 'is-done' : ''} ${t.current ? 'is-current' : ''}" ${t.current ? html`aria-current="step"` : ''}>
            <span class="tracking-dot">${t.done ? icon('check', { size: 13, stroke: 2.6 }) : ''}</span>
            <span class="tracking-label">${t.label}</span>
            <span class="tracking-time">${t.at ? formatDateTime(t.at) : 'ausstehend'}</span>
          </li>`)}
      </ol>
      ${r.adminNote ? html`<div class="note-box"><p class="review-label">Nachricht vom Shop</p><p>${r.adminNote}</p></div>` : ''}
      ${r.status === 'angenommen' && r.book ? html`
        <p class="alert alert-success">${icon('check', { size: 20 })}<span>Ihr Buch ist im Shop: <a href="#/buch/${encodeURIComponent(r.book.id)}">„${r.book.title}“ ansehen</a> · ${euro(r.book.priceCents)} · ${r.book.stock} auf Lager</span></p>` : ''}
      ${OPEN.includes(r.status) ? html`
        <div class="form-footer">
          <p class="hint">Sie bekommen eine E-Mail, sobald sich etwas ändert.</p>
          <button class="btn btn-outline" type="button" data-withdraw>Anfrage zurückziehen</button>
        </div>` : ''}
    </section>

    <section class="review-grid" style="margin-top:32px" aria-label="Ihre Angaben">
      <div class="review-block">
        <h3 class="review-label">Beschreibung</h3>
        <p class="pre-line">${r.description}</p>
      </div>
      <div class="review-block">
        <h3 class="review-label">Angebot</h3>
        <p>Wunschpreis <strong class="price">${euro(r.priceCents)}</strong></p>
        <p>Exemplare ${num(r.copies)}</p>
        <p>ISBN ${r.isbn || html`<span class="muted">noch keine</span>`}</p>
      </div>
      ${r.message ? html`<div class="review-block"><h3 class="review-label">Ihre Nachricht</h3><p class="pre-line">${r.message}</p></div>` : ''}
    </section>
    ${r.sample ? html`
      <section class="section" aria-labelledby="ls-title">
        <h2 class="section-title" id="ls-title">Leseprobe</h2>
        <blockquote class="sample">${r.sample}</blockquote>
      </section>` : ''}`);

  draw();
  body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-withdraw]');
    if (!btn) return;
    const ok = await confirmDialog({
      title: 'Anfrage zurückziehen?',
      message: `„${r.title}“ wird nicht mehr geprüft. Sie können das Buch später erneut einreichen.`,
      confirmLabel: 'Zurückziehen', cancelLabel: 'Behalten',
    });
    if (!ok) return;
    const reset = busy(btn, 'Wird zurückgezogen …');
    try {
      r = await api.withdrawRequest(r.number);
      toast('Ihre Anfrage wurde zurückgezogen.', { type: 'success' });
      draw();
    } catch (err) {
      reset();
      if (err.status !== 401) toast(err.message, { type: 'error' });
    }
  });
}

// ---------------------------------------------------------------------------
// Neue Anfrage: „Nimmt der Shop mein Buch auf?“
// ---------------------------------------------------------------------------
export async function renderAutorAnfrageNeu(ctx, main) {
  setTitle('Buch einreichen');
  const body = authorShell(main, '#/autor/anfrage/neu', 'Buch einreichen', 'Erzählen Sie uns von Ihrem Buch. Felder ohne Zusatz sind Pflichtfelder.');
  let cats = [];
  try { cats = await api.categories(); } catch { /* Fächer optional – Freitext bleibt möglich */ }
  if (!ctx.isCurrent()) return;

  mount(body, html`
    <form class="form-card request-form" id="rq-form" novalidate>
      <h2 class="form-card-title">Das Buch</h2>
      <div id="rq-error"></div>
      <div class="form-grid">
        <div class="field col-4">
          <label class="label" for="rq-title">Titel</label>
          <input class="input" id="rq-title" name="title" maxlength="200" required aria-required="true">
        </div>
        <div class="field col-2">
          <label class="label" for="rq-category">Fach</label>
          <select class="select" id="rq-category" name="category" required aria-required="true">
            <option value="">Bitte wählen …</option>
            ${cats.map((c) => html`<option value="${c.name}">${c.name}</option>`)}
          </select>
        </div>
        <div class="field col-2">
          <label class="label" for="rq-price">Wunschpreis</label>
          <div class="price-input"><input class="input" id="rq-price" name="price" inputmode="decimal" placeholder="z. B. 24,00" required aria-required="true"><span class="price-input-suffix">€</span></div>
        </div>
        <div class="field col-2">
          <label class="label" for="rq-copies">Exemplare</label>
          <input class="input" id="rq-copies" name="copies" type="number" min="1" max="10000" step="1" value="20" required aria-required="true">
        </div>
        <div class="field col-2">
          <label class="label" for="rq-isbn">ISBN <span class="muted">(freiwillig)</span></label>
          <input class="input" id="rq-isbn" name="isbn" inputmode="numeric" autocomplete="off">
        </div>
        <div class="field col-6">
          <label class="label" for="rq-desc">Beschreibung / Klappentext</label>
          <textarea class="textarea" id="rq-desc" name="description" rows="5" maxlength="5000" required aria-required="true"></textarea>
          <p class="hint">Worum geht es? Für wen ist das Buch? Mindestens 30 Zeichen – erscheint später im Shop.</p>
        </div>
        <div class="field col-6">
          <label class="label" for="rq-sample">Leseprobe <span class="muted">(freiwillig)</span></label>
          <textarea class="textarea" id="rq-sample" name="sample" rows="6" maxlength="10000"></textarea>
          <p class="hint">Ein Abschnitt aus dem Buch, höchstens 10 000 Zeichen.</p>
        </div>
        <div class="field col-6">
          <label class="label" for="rq-message">Nachricht an uns <span class="muted">(freiwillig)</span></label>
          <textarea class="textarea" id="rq-message" name="message" rows="3" maxlength="2000"></textarea>
        </div>
      </div>
      <div class="form-footer">
        <p class="hint">Mit dem Absenden sehen wir auch Ihre <a href="#/autor/profil">Vorstellung</a>.</p>
        <button class="btn btn-primary btn-lg" type="submit">${icon('feather', { size: 18 })} Anfrage absenden</button>
      </div>
    </form>`);

  const form = body.querySelector('#rq-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    form.querySelector('#rq-error').innerHTML = '';
    const v = (k) => form.elements[k].value.trim();
    const data = { title: v('title'), category: v('category'), isbn: v('isbn'), description: v('description'), sample: v('sample'), message: v('message') };
    const errors = {};
    const parsed = parseEuro(v('price'));
    const price = parsed.ok ? parsed.cents : null;
    const copies = Number(v('copies'));
    if (!data.title) errors.title = 'Bitte den Titel angeben.';
    if (!data.category) errors.category = 'Bitte ein Fach wählen.';
    if (price === null || price < 100 || price > 100_000) errors.price = 'Bitte einen Preis zwischen 1 € und 1000 € angeben.';
    if (!Number.isInteger(copies) || copies < 1 || copies > 10_000) errors.copies = 'Bitte 1 bis 10 000 Exemplare angeben.';
    if (data.isbn && !isValidIsbn(data.isbn)) errors.isbn = 'Ungültige ISBN – oder leer lassen.';
    if (data.description.length < 30) errors.description = 'Bitte beschreiben Sie das Buch in mindestens 30 Zeichen.';
    for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
    if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }

    const reset = busy(form.querySelector('[type="submit"]'), 'Wird gesendet …');
    try {
      const r = await api.createRequest({ ...data, priceCents: price, copies });
      toast(`Danke! Ihre Anfrage ${r.number} ist eingegangen.`, { type: 'success' });
      navigate(`/autor/anfrage/${encodeURIComponent(r.number)}`, { replace: true });
    } catch (err) {
      reset();
      if (err.status === 401) return;
      for (const [k, m] of Object.entries(err.fields || {})) setFieldError(form, k === 'priceCents' ? 'price' : k, m);
      mount(form.querySelector('#rq-error'), errorAlert('Anfrage nicht gesendet', err.message));
    }
  });
}

// ---------------------------------------------------------------------------
// Meine Vorstellung (Profil)
// ---------------------------------------------------------------------------
export async function renderAutorProfil(ctx, main) {
  setTitle('Meine Vorstellung');
  const body = authorShell(main, '#/autor/profil', 'Meine Vorstellung', 'So stellen wir Sie im Shop neben Ihren Büchern vor.');
  mount(body, html`<div class="skeleton" style="height:320px"></div>`);
  let a;
  try {
    a = await api.authorProfile();
  } catch (err) {
    if (!ctx.isCurrent() || err.status === 401) return;
    mount(body, errorAlert('Ihre Daten konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  setAuthor(a);

  mount(body, html`
    <div class="profile-layout">
      <form class="form-card" id="ap-form" novalidate>
        <h2 class="form-card-title">Über mich</h2>
        <div id="ap-error"></div>
        ${profileFields(a, 'ap')}
        <div class="field">
          <span class="label">E-Mail-Adresse (nur für uns sichtbar)</span>
          <p class="input input-static">${a.email}</p>
        </div>
        <div class="form-footer">
          <p class="hint">Autorin / Autor seit ${formatDate(a.createdAt)}</p>
          <button class="btn btn-primary" type="submit">Speichern</button>
        </div>
      </form>
      <aside class="author-card" aria-label="Vorschau" id="ap-preview"></aside>
    </div>`);

  const form = body.querySelector('#ap-form');
  const preview = body.querySelector('#ap-preview');
  const drawPreview = () => {
    const p = readProfile(form);
    mount(preview, authorCard({ ...p, id: a.id }, { label: 'Vorschau im Shop', link: false }));
  };
  drawPreview();
  form.addEventListener('input', drawPreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    form.querySelector('#ap-error').innerHTML = '';
    const data = readProfile(form);
    const errors = checkAuthorProfile(data);
    for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
    if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]')?.focus(); return; }
    const reset = busy(form.querySelector('[type="submit"]'), 'Speichern …');
    try {
      a = await api.updateAuthorProfile(data);
      setAuthor(a);
      reset();
      toast('Ihre Vorstellung ist gespeichert.', { type: 'success' });
    } catch (err) {
      reset();
      if (err.status === 401) return;
      for (const [k, m] of Object.entries(err.fields || {})) setFieldError(form, k, m);
      mount(form.querySelector('#ap-error'), errorAlert('Nicht gespeichert', err.message));
    }
  });
}

/** Initialen für das runde Namensschild */
export const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/** Kärtchen „Über die Autorin / den Autor“ – Profil-Vorschau, Buchseite, Autorenliste */
export function authorCard(a, { label = 'Über die Autorin / den Autor', link = true } = {}) {
  return html`
    <div class="author-box">
      <p class="review-label">${label}</p>
      <div class="author-box-head">
        <span class="avatar" aria-hidden="true">${initials(a.name)}</span>
        <div>
          <p class="author-box-name">${link ? html`<a href="#/autoren/${encodeURIComponent(a.id)}">${a.name || 'Ihr Name'}</a>` : a.name || 'Ihr Name'}</p>
          ${a.city ? html`<p class="muted">${a.city}</p>` : ''}
        </div>
      </div>
      <p class="author-box-bio">${a.bio || '…'}</p>
      ${a.website ? html`<p><a href="${a.website}" target="_blank" rel="noopener noreferrer">${a.website.replace(/^https?:\/\//, '')}</a></p>` : ''}
    </div>`;
}
