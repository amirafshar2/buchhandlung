// Demo-Postfach: Ein lokaler Schul-Shop hat keinen Mailserver. Alle E-Mails des Shops
// (Willkommen, Passwort zurücksetzen, Bestellbestätigung, Versandstatus) landen hier.
import { api } from '../api.js';
import { navigate } from '../router.js';
import { getCustomer } from '../store.js';
import { html, mount, icon, setTitle, errorAlert, emptyState } from '../ui.js';
import { formatDateTime, isValidEmail } from '../format.js';

/** Links im Mailtext anklickbar machen – nur Links auf diesen Shop */
function linkify(text) {
  const parts = String(text).split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) => {
    if (i % 2 === 0) return p;
    try {
      const u = new URL(p);
      if (!['localhost', '127.0.0.1', '[::1]', location.hostname].includes(u.hostname)) return p;
      return html`<a href="${u.hash || '#/'}">${p}</a>`;
    } catch { return p; }
  });
}

export async function renderPostfach(ctx, main) {
  setTitle('Demo-Postfach');
  const email = (ctx.query.get('email') || getCustomer()?.email || '').trim();
  mount(main, html`
    <div class="container page">
      <header class="page-head">
        <h1 class="page-title" tabindex="-1">Demo-Postfach</h1>
        <p class="page-sub">Der Shop läuft lokal ohne Mailserver. Alle E-Mails, die er verschickt, erscheinen hier.</p>
      </header>
      <form class="mailbox-form" id="mb-form" role="search">
        <label class="label" for="mb-email">E-Mail-Adresse</label>
        <div class="mailbox-row">
          <input class="input" id="mb-email" name="email" type="email" value="${email}" autocomplete="email" placeholder="name@beispiel.de">
          <button class="btn btn-primary" type="submit">${icon('mail', { size: 18 })} Postfach öffnen</button>
        </div>
      </form>
      <div id="mb-body" style="margin-top:28px"></div>
    </div>`);

  main.querySelector('#mb-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.currentTarget.elements.email.value.trim();
    navigate(`/postfach?email=${encodeURIComponent(v)}`, { replace: true, focus: '#mb-body h2' });
  });

  const body = main.querySelector('#mb-body');
  if (!email) return;
  if (!isValidEmail(email)) { mount(body, errorAlert('Bitte eine gültige E-Mail-Adresse eingeben.')); return; }
  mount(body, html`<div class="skeleton" style="height:200px"></div>`);
  let mails;
  try {
    mails = await api.mailbox(email);
  } catch (err) {
    if (!ctx.isCurrent()) return;
    mount(body, errorAlert('Das Postfach konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  if (!mails.length) {
    mount(body, emptyState({ iconName: 'mail', title: 'Keine E-Mails', text: `An ${email} wurde noch nichts verschickt.` }));
    return;
  }
  mount(body, html`
    <h2 class="section-title" tabindex="-1">${mails.length} ${mails.length === 1 ? 'E-Mail' : 'E-Mails'} an ${email}</h2>
    <ul class="mail-list">
      ${mails.map((m, i) => html`
        <li>
          <details class="mail" ${i === 0 ? html`open` : ''}>
            <summary><span class="mail-subject">${m.subject}</span><span class="mail-date">${formatDateTime(m.createdAt)}</span></summary>
            <pre class="mail-body">${linkify(m.body)}</pre>
          </details>
        </li>`)}
    </ul>`);
}
