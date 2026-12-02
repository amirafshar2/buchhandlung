// UI-Werkzeuge: sicheres HTML-Templating, Symbole, Toasts, Bestätigungsdialog.

// ---------------------------------------------------------------------------
// Sicheres HTML: Jeder eingesetzte Wert wird escaped, außer er ist mit raw()
// bzw. als Ergebnis eines html``-Aufrufs ausdrücklich als HTML markiert.
// ---------------------------------------------------------------------------
class SafeHtml {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

/** Text für HTML-Inhalt und Attributwerte unschädlich machen */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (c) => ESC[c]);
}

/** Vertrauenswürdiges HTML (nur für eigene Konstanten!) */
export function raw(s) {
  return new SafeHtml(String(s ?? ''));
}

function renderValue(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof SafeHtml) return v.s;
  if (Array.isArray(v)) return v.map(renderValue).join('');
  return esc(v);
}

/** Tagged Template: html`<p>${nutzerText}</p>` */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += renderValue(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Inhalt eines Elements ersetzen */
export function mount(el, tpl) {
  el.innerHTML = String(tpl);
  return el;
}

export function setTitle(title) {
  document.title = title ? `${title} · Bücher der besonderen Art` : 'Bücher der besonderen Art – Erstausgaben & besondere Bücher';
}

// ---------------------------------------------------------------------------
// Symbole (Linien-Icons, 24er Raster, currentColor)
// ---------------------------------------------------------------------------
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1.2"/><circle cx="17" cy="20.5" r="1.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".6" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6"/>',
  books: '<path d="M4 4h4v16H4zM9 4h4v16H9z"/><path d="m14.5 5.2 3.8-1 4 15.4-3.8 1z"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  sort: '<path d="m7 10 5-5 5 5M7 14l5 5 5-5" opacity=".35"/><path d="m7 10 5-5 5 5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
  dashboard: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',
  package: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3 5 6v6c0 4.5 3 7.6 7 9 4-1.4 7-4.5 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  feather: '<path d="M20 4c-6 0-12 4-13 13l-3 3"/><path d="M7 17c5 0 9-3 10-8M10 14h5"/>',
  store: '<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  heart: '<path d="M12 20s-7.5-4.6-9-9.3C1.9 7.3 4.1 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.1 0 5.3 2.8 4.2 6.2C19.5 15.4 12 20 12 20Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
};

/** Inline-SVG; ohne label dekorativ (aria-hidden) */
export function icon(name, { size = 20, label = '', stroke = 1.6, cls = '' } = {}) {
  const body = ICONS[name] || '';
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true" focusable="false"';
  return raw(`<svg class="${esc(cls)}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${body}</svg>`);
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------
const MAX_TOASTS = 3;

/**
 * Kurze Meldung unten rechts.
 * @param {string} message
 * @param {{type?:'success'|'info'|'error', action?:{label:string, href:string}, timeout?:number}} opts
 */
export function toast(message, { type = 'info', action = null, timeout } = {}) {
  const region = document.getElementById('toasts');
  if (!region) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  // Fehler werden sofort vorgelesen, andere höflich
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info';
  mount(el, html`
    ${icon(iconName, { size: 20, stroke: type === 'error' ? 2 : 1.8 })}
    <div class="toast-msg">
      <div>${message}</div>
      ${action ? html`<a class="toast-action" href="${action.href}">${action.label}</a>` : ''}
    </div>
    <button class="icon-btn toast-close" type="button" aria-label="Meldung schließen">${icon('close', { size: 16, stroke: 2 })}</button>
  `);

  let timer = null;
  const close = () => {
    clearTimeout(timer);
    if (el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 260);
  };
  const ms = timeout ?? (type === 'error' ? 7000 : 4200);
  const arm = () => { clearTimeout(timer); timer = setTimeout(close, ms); };

  el.querySelector('.toast-close').addEventListener('click', close);
  el.querySelector('.toast-action')?.addEventListener('click', close);
  // Beim Überfahren/Fokus pausieren, damit man in Ruhe lesen kann
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', arm);
  el.addEventListener('focusin', () => clearTimeout(timer));
  el.addEventListener('focusout', arm);

  region.appendChild(el);
  while (region.children.length > MAX_TOASTS) region.firstElementChild.remove();
  arm();
}

// ---------------------------------------------------------------------------
// Bestätigungsdialog (natives <dialog>: Fokusfalle + Escape inklusive)
// ---------------------------------------------------------------------------
let dialogSeq = 0;

/**
 * @returns {Promise<boolean>} true bei Bestätigung
 */
export function confirmDialog({ title, message, confirmLabel = 'Bestätigen', cancelLabel = 'Abbrechen', iconName = 'alert' }) {
  return new Promise((resolve) => {
    const id = `dlg-${++dialogSeq}`;
    const opener = document.activeElement;
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.setAttribute('aria-labelledby', `${id}-title`);
    dlg.setAttribute('aria-describedby', `${id}-text`);
    mount(dlg, html`
      <form method="dialog" class="dialog-inner">
        <div class="dialog-icon">${icon(iconName, { size: 22, stroke: 1.8 })}</div>
        <h2 class="dialog-title" id="${id}-title">${title}</h2>
        <p class="dialog-text" id="${id}-text">${message}</p>
        <div class="dialog-actions">
          <button class="btn btn-outline" value="cancel" data-cancel>${cancelLabel}</button>
          <button class="btn btn-primary" value="confirm">${confirmLabel}</button>
        </div>
      </form>
    `);
    document.body.appendChild(dlg);

    dlg.addEventListener('close', () => {
      const ok = dlg.returnValue === 'confirm';
      dlg.remove();
      // Fokus an den Auslöser zurückgeben
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
      resolve(ok);
    });
    // Klick auf den abgedunkelten Hintergrund schließt
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close('cancel');
    });

    dlg.returnValue = '';
    dlg.showModal();
    // Sicherere Wahl vorfokussieren
    dlg.querySelector('[data-cancel]').focus();
  });
}

// ---------------------------------------------------------------------------
// Kleine Helfer
// ---------------------------------------------------------------------------
export function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** Knopf in Ladezustand versetzen; gibt eine Rücksetz-Funktion zurück */
export function busy(button, label = 'Bitte warten …') {
  if (!button) return () => {};
  const prev = button.innerHTML;
  const wasDisabled = button.disabled;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  mount(button, html`<span class="spinner" aria-hidden="true"></span><span>${label}</span>`);
  return () => {
    button.innerHTML = prev;
    button.disabled = wasDisabled;
    button.removeAttribute('aria-busy');
  };
}

/** Fehlerkasten im Inhalt (schwarz, Symbol, fett) */
export function errorAlert(title, text = '', extra = '') {
  return html`
    <div class="alert alert-error" role="alert">
      ${icon('alert', { size: 22, stroke: 2 })}
      <div class="alert-body">
        <p class="alert-title">${title}</p>
        ${text ? html`<p>${text}</p>` : ''}
        ${extra}
      </div>
    </div>`;
}

/** Leerer Zustand */
export function emptyState({ iconName = 'book', title, text = '', actions = '' }) {
  return html`
    <div class="empty">
      <div class="empty-icon">${icon(iconName, { size: 28, stroke: 1.4 })}</div>
      <h2 class="empty-title">${title}</h2>
      ${text ? html`<p class="empty-text">${text}</p>` : ''}
      ${actions ? html`<div class="empty-actions">${actions}</div>` : ''}
    </div>`;
}

/** Feldfehler unter einem Eingabefeld setzen oder entfernen */
export function setFieldError(form, name, message) {
  const input = form.querySelector(`[name="${CSS.escape(name)}"]`);
  const errId = `err-${name.replace(/[^a-z0-9_-]/gi, '_')}`;
  form.querySelector(`#${CSS.escape(errId)}`)?.remove();
  if (!input) return;
  const describedBy = (input.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== errId);
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'field-error';
    p.id = errId;
    mount(p, html`${icon('alert', { size: 16, stroke: 2.2 })}<span>${message}</span>`);
    const anchor = input.closest('.field-control') || input;
    anchor.insertAdjacentElement('afterend', p);
    describedBy.push(errId);
  } else {
    input.removeAttribute('aria-invalid');
  }
  if (describedBy.length) input.setAttribute('aria-describedby', describedBy.join(' '));
  else input.removeAttribute('aria-describedby');
}

/** Alle Feldfehler eines Formulars entfernen */
export function clearFieldErrors(form) {
  form.querySelectorAll('.field-error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid="true"]').forEach((i) => {
    i.removeAttribute('aria-invalid');
    const ids = (i.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && !x.startsWith('err-'));
    if (ids.length) i.setAttribute('aria-describedby', ids.join(' '));
    else i.removeAttribute('aria-describedby');
  });
}
