// Einstieg: Routen, Header (Suche, Fächer, Konto-Menü, Warenkorb-Zähler),
// globale Ereignisse (In den Warenkorb, 401-Behandlung).
import { route, setNotFound, setBeforeEach, setAfterEach, start, navigate, parseHash } from './router.js';
import { api, onUnauthorized } from './api.js';
import { cart, on, getToken, setToken, getRole, setRole, clearSession, getCustomer, setCustomer, getAuthor, setAuthor, startSession } from './store.js';
import { html, mount, icon, toast, setTitle, emptyState } from './ui.js';

import { renderHome } from './views/home.js';
import { renderListing } from './views/listing.js';
import { renderProduct } from './views/product.js';
import { renderCart } from './views/cart.js';
import { renderCheckout } from './views/checkout.js';
import { renderConfirmation } from './views/confirmation.js';
import { renderLogin } from './views/login.js';
import { renderAdminOverview } from './views/admin/overview.js';
import { renderAdminBooks } from './views/admin/books.js';
import { renderAdminBookForm } from './views/admin/book-form.js';
import { renderAdminOrders } from './views/admin/orders.js';
import { renderAnmelden, renderRegistrieren, renderPasswortVergessen, renderPasswortNeu } from './views/kunde/anmeldung.js';
import { renderKonto, renderMeineBestellungen, renderBestellung } from './views/kunde/konto.js';
import { renderMerkliste } from './views/kunde/merkliste.js';
import { renderPostfach } from './views/postfach.js';
import { renderAdminRequests } from './views/admin/requests.js';
import { renderAutorWerden, renderAutorAnmelden } from './views/autor/anmeldung.js';
import { renderAutorUebersicht, renderAutorAnfrage, renderAutorAnfrageNeu, renderAutorProfil } from './views/autor/bereich.js';
import { renderAutoren, renderAutor } from './views/autoren.js';
import { renderUeberUns } from './views/ueber-uns.js';

// ---------------------------------------------------------------------------
// Routen (siehe ARCHITEKTUR.md)
// ---------------------------------------------------------------------------
route('/', renderHome);
route('/suche', renderListing);
route('/fach/:name', renderListing);
route('/buch/:id', renderProduct);
route('/warenkorb', renderCart);
route('/kasse', renderCheckout);
route('/bestellt/:nummer', renderConfirmation);
route('/login', renderLogin);
route('/admin', renderAdminOverview);
route('/admin/buecher', renderAdminBooks);
route('/admin/buch/neu', renderAdminBookForm); // vor '/admin/buch/:id' registrieren
route('/admin/buch/:id', renderAdminBookForm);
route('/admin/bestellungen', renderAdminOrders);
route('/admin/anfragen', renderAdminRequests);
// Kundenkonto
route('/anmelden', renderAnmelden);
route('/registrieren', renderRegistrieren);
route('/passwort-vergessen', renderPasswortVergessen);
route('/passwort-neu', renderPasswortNeu);
route('/konto', renderKonto);
route('/konto/bestellungen', renderMeineBestellungen);
route('/konto/bestellung/:nummer', renderBestellung);
route('/merkliste', renderMerkliste);
route('/postfach', renderPostfach);
// Autorinnen und Autoren
route('/autor-werden', renderAutorWerden);
route('/autor/anmelden', renderAutorAnmelden);
route('/autor', renderAutorUebersicht);
route('/autor/anfrage/neu', renderAutorAnfrageNeu); // vor '/autor/anfrage/:nummer'
route('/autor/anfrage/:nummer', renderAutorAnfrage);
route('/autor/profil', renderAutorProfil);
route('/autoren', renderAutoren);
route('/autoren/:id', renderAutor);
// Über uns
route('/wer-wir-sind', renderUeberUns);

/** Seiten, die ein Kundenkonto brauchen */
const needsKunde = (path) => path === '/konto' || path.startsWith('/konto/') || path === '/merkliste';
/** Seiten, die ein Autorenkonto brauchen (außer der Anmeldung selbst) */
const needsAutor = (path) => (path === '/autor' || path.startsWith('/autor/')) && path !== '/autor/anmelden';

setNotFound((ctx, main) => {
  setTitle('Seite nicht gefunden');
  mount(main, html`
    <div class="container page">
      <h1 class="visually-hidden">Seite nicht gefunden</h1>
      ${emptyState({
        iconName: 'book',
        title: 'Diese Seite gibt es nicht',
        text: 'Vielleicht hat sich ein Tippfehler eingeschlichen – oder das Kapitel wurde nie geschrieben.',
        actions: html`<a class="btn btn-primary" href="#/">Zur Startseite</a><a class="btn btn-outline" href="#/suche">Alle Bücher</a>`,
      })}
    </div>`);
});

// ---------------------------------------------------------------------------
// Rollenwechsel ohne Passwort (abschaltbar in data/config.json: "adminOhnePasswort")
// ---------------------------------------------------------------------------
let switchAllowed = true; // wird beim Start per /api/auth/me bestätigt

/** Gast → Admin mit einem Klick. Liefert true bei Erfolg. */
async function becomeAdmin({ next = '/admin', quiet = false } = {}) {
  try {
    // Kunde/Autor wird beim Wechsel zuerst abgemeldet (ein Token je Browser-Tab)
    if (getRole() === 'kunde' || getRole() === 'autor') { await api.logout().catch(() => {}); clearSession(); }
    const res = await api.switchToAdmin();
    setToken(res.token);
    setRole('admin');
    if (!quiet) toast('Sie sind jetzt Admin.', { type: 'success' });
    navigate(next, { replace: quiet });
    return true;
  } catch {
    switchAllowed = false;
    renderAccount();
    return false;
  }
}

/** Gast/Admin → Demo-Autorin mit einem Klick. Liefert true bei Erfolg. */
async function becomeAuthor({ next = '/autor', quiet = false } = {}) {
  try {
    if (getRole() !== 'gast') { await api.logout().catch(() => {}); clearSession(); }
    const res = await api.switchToAuthor();
    startSession(res);
    if (!quiet) toast(`Sie sind jetzt als Autorin ${res.author.name} angemeldet.`, { type: 'success' });
    navigate(next, { replace: quiet });
    return true;
  } catch {
    switchAllowed = false;
    renderAccount();
    return false;
  }
}

/** Admin/Kunde/Autor → Gast: Sitzung beenden, im Shop bleiben. */
async function becomeGuest() {
  const wasKunde = getRole() === 'kunde' || getRole() === 'autor';
  try { await api.logout(); } catch { /* Token ist ohnehin verworfen */ }
  clearSession();
  toast(wasKunde ? 'Sie wurden abgemeldet. Bis bald!' : switchAllowed ? 'Sie sind jetzt wieder Gast.' : 'Sie wurden abgemeldet.', { type: 'success' });
  const { path } = parseHash();
  if (path.startsWith('/admin') || needsKunde(path) || needsAutor(path)) navigate('/');
}

// Admin-Bereich nur mit Token; ohne Token direkt wechseln (falls erlaubt), sonst zum Login
setBeforeEach((ctx) => {
  closeAccountMenu();
  if (ctx.path.startsWith('/admin') && getRole() !== 'admin') {
    const target = ctx.path + (ctx.query.toString() ? `?${ctx.query}` : '');
    const toLogin = () => navigate(`/login?weiter=${encodeURIComponent(target)}`, { replace: true });
    if (switchAllowed) becomeAdmin({ next: target, quiet: true }).then((ok) => { if (!ok) toLogin(); });
    else toLogin();
    return false;
  }
  // Konto-Seiten nur für angemeldete Kunden
  if (needsKunde(ctx.path) && getRole() !== 'kunde') {
    const target = ctx.path + (ctx.query.toString() ? `?${ctx.query}` : '');
    navigate(`/anmelden?weiter=${encodeURIComponent(target)}`, { replace: true });
    return false;
  }
  // Autorenbereich nur für angemeldete Autoren
  if (needsAutor(ctx.path) && getRole() !== 'autor') {
    navigate(`/autor/anmelden?weiter=${encodeURIComponent(ctx.path)}`, { replace: true });
    return false;
  }
  return true;
});

setAfterEach((ctx) => {
  syncHeader(ctx);
});

// Abgelaufenes Token → passende Anmeldung (Kunde oder Admin)
let redirecting = false;
onUnauthorized((err, kind) => {
  if (redirecting) return;
  redirecting = true;
  setTimeout(() => { redirecting = false; }, 500);
  if (kind === 'kunde') {
    const { full } = parseHash();
    if (getRole() === 'kunde') {
      clearSession();
      toast('Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.', { type: 'info' });
    } else {
      toast('Bitte melden Sie sich mit Ihrem Kundenkonto an.', { type: 'info' });
    }
    navigate(`/anmelden?weiter=${encodeURIComponent(full)}`, { replace: true });
    return;
  }
  if (kind === 'autor') {
    const { path } = parseHash();
    if (getRole() === 'autor') clearSession();
    toast('Bitte melden Sie sich mit Ihrem Autorenkonto an.', { type: 'info' });
    navigate(`/autor/anmelden?weiter=${encodeURIComponent(needsAutor(path) ? path : '/autor')}`, { replace: true });
    return;
  }
  clearSession();
  const { path } = parseHash();
  const target = path.startsWith('/admin') ? path : '/admin';
  const toLogin = () => {
    toast('Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.', { type: 'info' });
    navigate(`/login?weiter=${encodeURIComponent(target)}`, { replace: true });
  };
  // Mit erlaubtem Wechsel einfach still neu als Admin einsteigen (z. B. nach Serverneustart)
  const retry = switchAllowed ? becomeAdmin({ next: target, quiet: true }) : Promise.resolve(false);
  retry.then((ok) => { if (!ok) toLogin(); });
});

// ---------------------------------------------------------------------------
// Header: Suche
// ---------------------------------------------------------------------------
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-q');
const searchSelect = document.getElementById('search-fach');

searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const sp = new URLSearchParams();
  const q = searchInput.value.trim();
  const fach = searchSelect.value;
  if (q) sp.set('q', q);
  if (fach) sp.set('fach', fach);
  const s = sp.toString();
  navigate(s ? `/suche?${s}` : '/suche');
});

/** Suchfeld, Fach-Auswahl und aktive Kategorie an die Route anpassen */
function syncHeader(ctx) {
  const onListing = ctx.path === '/suche' || ctx.path.startsWith('/fach/');
  const fach = ctx.params.name ?? (onListing ? ctx.query.get('fach') || '' : '');
  if (onListing) {
    searchInput.value = ctx.query.get('q') || '';
    if ([...searchSelect.options].some((o) => o.value === fach)) searchSelect.value = fach;
  } else {
    searchInput.value = '';
    searchSelect.value = '';
  }
  document.querySelectorAll('#catnav-list a').forEach((a) => {
    const active = onListing && !ctx.query.get('q') && a.dataset.fach === fach;
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  // Aktiven Fach-Link auf Mobil in den sichtbaren Bereich holen
  document.querySelector('#catnav-list a[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---------------------------------------------------------------------------
// Header: Fächer (Dropdown + Kategorienleiste)
// ---------------------------------------------------------------------------
async function loadCategories(fresh = false) {
  let cats;
  try {
    cats = await api.categories({ fresh });
  } catch {
    return; // Header funktioniert auch ohne Fächer
  }
  const withBooks = cats.filter((c) => c.count > 0);
  const current = searchSelect.value;
  mount(searchSelect, html`
    <option value="">Alle Fächer</option>
    ${cats.map((c) => html`<option value="${c.name}">${c.name}</option>`)}`);
  searchSelect.value = cats.some((c) => c.name === current) ? current : '';

  mount(document.getElementById('catnav-list'), html`
    <li><a href="#/suche" data-fach="">Alle Bücher</a></li>
    ${withBooks.map((c) => html`<li><a href="#/fach/${encodeURIComponent(c.name)}" data-fach="${c.name}">${c.name}</a></li>`)}`);
  const { path, query } = parseHash();
  const m = /^\/fach\/(.+)$/.exec(path);
  let name = '';
  try { name = m ? decodeURIComponent(m[1]) : ''; } catch { name = m ? m[1] : ''; }
  syncHeader({ path, query, params: m ? { name } : {} });
}

on('categories', () => loadCategories(true));

// ---------------------------------------------------------------------------
// Header: Konto-Menü (Gast/Admin)
// ---------------------------------------------------------------------------
const accountBtn = document.getElementById('account-btn');
const accountMenu = document.getElementById('account-menu');
const accountRole = document.getElementById('account-role');

function renderAccount() {
  const role = getRole();
  const admin = role === 'admin';
  const kunde = role === 'kunde' ? getCustomer() : null;
  const autor = role === 'autor' ? getAuthor() : null;
  document.body.classList.toggle('is-admin', admin);
  const firstName = (n) => n.split(' ')[0] || n;
  const who = admin ? 'Admin' : kunde ? firstName(kunde.name) : autor ? `${firstName(autor.name)} (Autor/in)` : 'Gast';
  accountRole.textContent = who;
  accountBtn.setAttribute('aria-label', `Konto: angemeldet als ${who}`);
  if (kunde) {
    mount(accountMenu, html`
      <p class="account-menu-head">Angemeldet als <strong>${kunde.name}</strong><br><span class="muted">${kunde.email}</span></p>
      <a class="menu-item" href="#/konto">${icon('user', { size: 18 })} Mein Konto</a>
      <a class="menu-item" href="#/konto/bestellungen">${icon('package', { size: 18 })} Meine Bestellungen</a>
      <a class="menu-item" href="#/merkliste">${icon('heart', { size: 18 })} Merkliste</a>
      <a class="menu-item" href="#/postfach">${icon('mail', { size: 18 })} Demo-Postfach</a>
      <button class="menu-item" type="button" data-logout>${icon('logout', { size: 18 })} Abmelden</button>
    `);
    return;
  }
  if (autor) {
    mount(accountMenu, html`
      <p class="account-menu-head">Autor/in <strong>${autor.name}</strong><br><span class="muted">${autor.email}</span></p>
      <a class="menu-item" href="#/autor">${icon('feather', { size: 18 })} Meine Anfragen</a>
      <a class="menu-item" href="#/autor/anfrage/neu">${icon('plus', { size: 18 })} Buch einreichen</a>
      <a class="menu-item" href="#/autor/profil">${icon('user', { size: 18 })} Meine Vorstellung</a>
      <a class="menu-item" href="#/postfach">${icon('mail', { size: 18 })} Demo-Postfach</a>
      ${switchAllowed ? html`<button class="menu-item" type="button" data-switch-admin>${icon('dashboard', { size: 18 })} Zu Admin wechseln</button>` : ''}
      <button class="menu-item" type="button" data-logout>${icon('logout', { size: 18 })} ${switchAllowed ? 'Zu Gast wechseln' : 'Abmelden'}</button>
    `);
    return;
  }
  mount(accountMenu, admin ? html`
    <p class="account-menu-head">Angemeldet als <strong>Administrator</strong></p>
    <a class="menu-item" href="#/admin">${icon('dashboard', { size: 18 })} Admin-Bereich</a>
    <a class="menu-item" href="#/admin/bestellungen">${icon('package', { size: 18 })} Bestellungen</a>
    <a class="menu-item" href="#/admin/anfragen">${icon('feather', { size: 18 })} Autorenanfragen</a>
    ${switchAllowed ? html`<button class="menu-item" type="button" data-switch-autor>${icon('feather', { size: 18 })} Zu Autor wechseln</button>` : ''}
    <button class="menu-item" type="button" data-logout>${icon('logout', { size: 18 })} ${switchAllowed ? 'Zu Gast wechseln' : 'Abmelden'}</button>
  ` : html`
    <p class="account-menu-head">Sie stöbern als <strong>Gast</strong></p>
    <a class="menu-item" href="#/anmelden">${icon('user', { size: 18 })} Anmelden</a>
    <a class="menu-item" href="#/registrieren">${icon('feather', { size: 18 })} Konto anlegen</a>
    ${switchAllowed
      ? html`<button class="menu-item" type="button" data-switch-autor>${icon('feather', { size: 18 })} Zu Autor wechseln</button>`
      : html`<a class="menu-item" href="#/autor/anmelden">${icon('feather', { size: 18 })} Als Autor anmelden</a>`}
    ${switchAllowed
      ? html`<button class="menu-item" type="button" data-switch-admin>${icon('dashboard', { size: 18 })} Zu Admin wechseln</button>`
      : html`<a class="menu-item" href="#/login">${icon('lock', { size: 18 })} Als Admin anmelden</a>`}
    <a class="menu-item" href="#/warenkorb">${icon('cart', { size: 18 })} Warenkorb</a>
  `);
}

function openAccountMenu() {
  accountMenu.hidden = false;
  accountBtn.setAttribute('aria-expanded', 'true');
}

function closeAccountMenu({ focusButton = false } = {}) {
  if (accountMenu.hidden) return;
  accountMenu.hidden = true;
  accountBtn.setAttribute('aria-expanded', 'false');
  if (focusButton) accountBtn.focus();
}

accountBtn.addEventListener('click', () => {
  if (accountMenu.hidden) {
    openAccountMenu();
    accountMenu.querySelector('a, button')?.focus();
  } else {
    closeAccountMenu();
  }
});

accountMenu.addEventListener('click', async (e) => {
  if (e.target.closest('[data-logout]')) {
    closeAccountMenu();
    await becomeGuest();
  } else if (e.target.closest('[data-switch-admin]')) {
    closeAccountMenu();
    if (!(await becomeAdmin())) navigate('/login?weiter=%2Fadmin');
  } else if (e.target.closest('[data-switch-autor]')) {
    closeAccountMenu();
    if (!(await becomeAuthor())) navigate('/autor/anmelden');
  } else if (e.target.closest('a')) {
    closeAccountMenu();
  }
});

// Escape schließt, Pfeiltasten wandern durch die Einträge
document.getElementById('account').addEventListener('keydown', (e) => {
  if (accountMenu.hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeAccountMenu({ focusButton: true });
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const items = [...accountMenu.querySelectorAll('a, button')];
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next].focus();
  }
});

// Klick außerhalb oder Fokus verlässt das Menü → schließen
document.addEventListener('click', (e) => {
  if (!e.target.closest('#account')) closeAccountMenu();
});
document.getElementById('account').addEventListener('focusout', (e) => {
  if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeAccountMenu();
});

on('role', renderAccount);
on('customer', renderAccount);
on('author', renderAccount);

// ---------------------------------------------------------------------------
// Warenkorb-Zähler im Header
// ---------------------------------------------------------------------------
const cartLink = document.getElementById('cart-link');
const cartCount = document.getElementById('cart-count');

function renderCartCount(bump = false) {
  const n = cart.count();
  cartCount.textContent = n > 99 ? '99+' : String(n);
  cartCount.dataset.count = String(n);
  cartLink.setAttribute('aria-label', n === 0 ? 'Warenkorb, leer' : `Warenkorb, ${n} ${n === 1 ? 'Artikel' : 'Artikel'}`);
  if (bump && n > 0) {
    cartCount.classList.remove('is-bumped');
    void cartCount.offsetWidth; // Animation neu starten
    cartCount.classList.add('is-bumped');
  }
}

on('cart', () => renderCartCount(true));

// ---------------------------------------------------------------------------
// „In den Warenkorb" auf Produktkarten (Ereignis-Delegation)
// ---------------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-add-to-cart]');
  if (!btn || btn.disabled) return;
  const id = btn.dataset.addToCart;
  const stock = Number(btn.dataset.stock) || 0;
  const title = btn.dataset.title || 'Buch';
  const res = cart.add(id, 1, stock);
  if (res.added > 0) {
    toast(`„${title}“ liegt im Warenkorb.`, { type: 'success', action: { label: 'Zum Warenkorb', href: '#/warenkorb' } });
  } else {
    toast(`Mehr als ${res.limit} ${res.limit === 1 ? 'Exemplar ist' : 'Exemplare sind'} von „${title}“ nicht verfügbar.`, { type: 'info', action: { label: 'Zum Warenkorb', href: '#/warenkorb' } });
  }
});

// Sprunglink: Fokus in den Inhalt, ohne den Hash zu ändern
document.getElementById('skip-link').addEventListener('click', (e) => {
  e.preventDefault();
  const main = document.getElementById('main');
  (main.querySelector('h1') || main).focus();
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
document.getElementById('footer-year').textContent = String(new Date().getFullYear());
api.info().then((info) => {
  const db = { mysql: 'MySQL', json: 'JSON-Dateien', sqlite: 'SQLite (Test)' }[info?.datenbank] || '';
  if (info?.version) document.getElementById('footer-version').textContent = `· Version ${info.version}${db ? ` · Datenbank: ${db}` : ''}`;
}).catch(() => {});
renderAccount();
renderCartCount();
loadCategories();

// Rolle und Wechsel-Schalter vom Server holen; Token prüfen (verfällt z. B. bei Serverneustart)
api.me().then((me) => {
  switchAllowed = me?.adminOhnePasswort !== false;
  if (me?.role === 'admin') setRole('admin');
  else if (me?.role === 'kunde') {
    setCustomer(me.kunde);
    setRole('kunde');
  } else if (me?.role === 'autor') {
    setRole('autor');
    setAuthor(me.autor);
  } else if (getToken()) {
    clearSession();
    const { path } = parseHash();
    if (path.startsWith('/admin')) {
      if (switchAllowed) becomeAdmin({ next: path, quiet: true });
      else navigate(`/login?weiter=${encodeURIComponent(path)}`, { replace: true });
    } else if (needsKunde(path)) {
      navigate(`/anmelden?weiter=${encodeURIComponent(path)}`, { replace: true });
    } else if (needsAutor(path)) {
      navigate(`/autor/anmelden?weiter=${encodeURIComponent(path)}`, { replace: true });
    }
  }
  renderAccount();
}).catch(() => { /* offline: Rolle beibehalten, 401 wird später behandelt */ });

start();
