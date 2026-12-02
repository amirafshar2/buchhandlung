// Anmeldung für die Verwaltung: Passwort oder – falls erlaubt – Wechsel ohne Passwort.
import { api } from '../api.js';
import { navigate } from '../router.js';
import { setToken, setRole, getRole, clearSession } from '../store.js';
import { html, mount, icon, setTitle, toast, busy, setFieldError, clearFieldErrors, errorAlert } from '../ui.js';

/** Nur interne Admin-Pfade als Rücksprungziel zulassen */
function safeNext(value) {
  const v = String(value || '');
  return /^\/admin(\/[^\s]*)?$/.test(v) ? v : '/admin';
}

export function renderLogin(ctx, main) {
  const next = safeNext(ctx.query.get('weiter'));
  if (getRole() === 'admin') {
    navigate(next, { replace: true });
    return;
  }
  setTitle('Anmeldung');

  mount(main, html`
    <div class="container login">
      <form class="login-card" id="login-form" novalidate>
        <div class="login-orn" aria-hidden="true">${icon('lock', { size: 22, stroke: 1.4 })}</div>
        <div>
          <h1 class="login-title" tabindex="-1">Verwaltung</h1>
          <p class="login-sub">Melden Sie sich an, um Bücher und Bestellungen zu verwalten.</p>
        </div>
        <div id="login-error"></div>
        <div class="field">
          <label class="label" for="login-password">Passwort</label>
          <div class="password-wrap field-control">
            <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" required aria-required="true">
            <button class="icon-btn" type="button" id="pw-toggle" aria-label="Passwort anzeigen" aria-pressed="false">${icon('eye', { size: 18 })}</button>
          </div>
        </div>
        <button class="btn btn-primary btn-lg btn-block" type="submit">Anmelden</button>
        <button class="btn btn-outline btn-lg btn-block" type="button" id="login-switch">Ohne Passwort als Admin fortfahren</button>
        <p class="hint" style="text-align:center"><a href="#/">Zurück zum Shop</a></p>
      </form>
    </div>`);

  const form = main.querySelector('#login-form');
  const input = form.querySelector('#login-password');
  const toggle = form.querySelector('#pw-toggle');
  const errorBox = form.querySelector('#login-error');

  // Wechsel ohne Passwort; ist er in config.json abgeschaltet, verschwindet der Knopf
  const switchBtn = form.querySelector('#login-switch');
  switchBtn.addEventListener('click', async () => {
    const reset = busy(switchBtn, 'Wechsle …');
    try {
      if (getRole() === 'kunde') { await api.logout().catch(() => {}); clearSession(); }
      const res = await api.switchToAdmin();
      setToken(res.token);
      setRole('admin');
      toast('Sie sind jetzt Admin.', { type: 'success' });
      navigate(next, { replace: true });
    } catch (err) {
      reset();
      switchBtn.hidden = true;
      mount(errorBox, errorAlert('Wechsel nicht möglich', err.message));
    }
  });
  api.me().then((me) => { if (me?.adminOhnePasswort === false) switchBtn.hidden = true; }).catch(() => {});

  toggle.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Passwort verbergen' : 'Passwort anzeigen');
    mount(toggle, icon(show ? 'eyeOff' : 'eye', { size: 18 }));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    errorBox.innerHTML = '';
    if (!input.value) {
      setFieldError(form, 'password', 'Bitte das Passwort eingeben.');
      input.focus();
      return;
    }
    const reset = busy(form.querySelector('[type="submit"]'), 'Anmelden …');
    try {
      const res = await api.login(input.value);
      if (getRole() === 'kunde') { await api.logout().catch(() => {}); clearSession(); }
      setToken(res.token);
      setRole('admin');
      toast('Willkommen in der Verwaltung.', { type: 'success' });
      navigate(next, { replace: true });
    } catch (err) {
      reset();
      if (err.status === 401) {
        setFieldError(form, 'password', 'Das Passwort ist nicht korrekt.');
        input.select();
        input.focus();
      } else {
        mount(errorBox, errorAlert('Anmeldung fehlgeschlagen', err.message));
      }
    }
  });
}
