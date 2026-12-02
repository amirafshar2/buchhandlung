// Kundenkonto: Anmelden (Story 2), Registrieren (Story 1), Passwort vergessen / neu (Story 3).
import { api } from '../../api.js';
import { navigate } from '../../router.js';
import { startSession, getRole } from '../../store.js';
import { html, mount, icon, setTitle, toast, busy, setFieldError, clearFieldErrors, errorAlert } from '../../ui.js';
import { isValidEmail } from '../../format.js';
import { MIN_PASSWORD_LENGTH } from '../../constants.js';

/** Nur interne Shop-Pfade als Rücksprungziel zulassen (kein Admin, keine fremden Adressen) */
export function safeNext(value, fallback = '/konto') {
  const v = String(value || '');
  return /^\/(?!\/|admin)[^\s]*$/.test(v) ? v : fallback;
}

const weiterParam = (next) => (next && next !== '/konto' ? `?weiter=${encodeURIComponent(next)}` : '');

export function passwordField(id, name, label, autocomplete, hint = '') {
  return html`
    <div class="field">
      <label class="label" for="${id}">${label}</label>
      <div class="password-wrap field-control">
        <input class="input" id="${id}" name="${name}" type="password" autocomplete="${autocomplete}" required aria-required="true"
          ${hint ? html`aria-describedby="${id}-hint"` : ''}>
        <button class="icon-btn" type="button" data-pw-toggle="${id}" aria-label="Passwort anzeigen" aria-pressed="false">${icon('eye', { size: 18 })}</button>
      </div>
      ${hint ? html`<p class="hint" id="${id}-hint">${hint}</p>` : ''}
    </div>`;
}

export function textField(id, name, label, autocomplete, type = 'text', value = '') {
  return html`
    <div class="field">
      <label class="label" for="${id}">${label}</label>
      <input class="input" id="${id}" name="${name}" type="${type}" autocomplete="${autocomplete}" value="${value}" required aria-required="true">
    </div>`;
}

export function wirePasswordToggles(root) {
  root.querySelectorAll('[data-pw-toggle]').forEach((btn) => btn.addEventListener('click', () => {
    const input = root.querySelector(`#${CSS.escape(btn.dataset.pwToggle)}`);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Passwort verbergen' : 'Passwort anzeigen');
    mount(btn, icon(show ? 'eyeOff' : 'eye', { size: 18 }));
  }));
}

/** Feldfehler setzen und das erste fehlerhafte Feld fokussieren */
export function showErrors(form, errors) {
  clearFieldErrors(form);
  for (const [k, m] of Object.entries(errors)) setFieldError(form, k, m);
  form.querySelector('[aria-invalid="true"]')?.focus();
  return Object.keys(errors).length > 0;
}

export function card(main, { title, sub, iconName, body }) {
  mount(main, html`
    <div class="container login">
      <form class="login-card" id="acc-form" novalidate>
        <div class="login-orn" aria-hidden="true">${icon(iconName, { size: 22, stroke: 1.4 })}</div>
        <div>
          <h1 class="login-title" tabindex="-1">${title}</h1>
          ${sub ? html`<p class="login-sub">${sub}</p>` : ''}
        </div>
        <div id="acc-error"></div>
        ${body}
      </form>
    </div>`);
  const form = main.querySelector('#acc-form');
  wirePasswordToggles(form);
  return { form, errorBox: form.querySelector('#acc-error') };
}

// ---------------------------------------------------------------------------
// Story 2: Anmelden
// ---------------------------------------------------------------------------
export function renderAnmelden(ctx, main) {
  const next = safeNext(ctx.query.get('weiter'));
  if (getRole() === 'kunde') { navigate(next, { replace: true }); return; }
  setTitle('Anmelden');
  const { form, errorBox } = card(main, {
    title: 'Anmelden',
    sub: 'Mit Ihrem Kundenkonto bestellen, Bestellungen verfolgen und Bücher merken.',
    iconName: 'user',
    body: html`
      ${ctx.query.get('hinweis') === 'kasse' ? html`<p class="alert">${icon('info', { size: 20 })}<span>Zum Bestellen melden Sie sich bitte an – oder legen in einer Minute ein Konto an.</span></p>` : ''}
      ${textField('li-email', 'email', 'E-Mail-Adresse', 'email', 'email', ctx.query.get('email') || '')}
      ${passwordField('li-password', 'password', 'Passwort', 'current-password')}
      <p class="hint" style="margin-top:-8px"><a href="#/passwort-vergessen">Passwort vergessen?</a></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">Anmelden</button>
      <p class="hint" style="text-align:center">Noch kein Konto? <a href="#/registrieren${weiterParam(next)}">Jetzt registrieren</a></p>`,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.innerHTML = '';
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const errors = {};
    if (!email) errors.email = 'Bitte die E-Mail-Adresse angeben.';
    if (!password) errors.password = 'Bitte das Passwort eingeben.';
    if (showErrors(form, errors)) return;
    const reset = busy(form.querySelector('[type="submit"]'), 'Anmelden …');
    try {
      const res = await api.customerLogin(email, password);
      startSession(res);
      toast(`Willkommen zurück, ${res.customer.name}!`, { type: 'success' });
      navigate(next, { replace: true });
    } catch (err) {
      reset();
      if (err.status === 401) {
        mount(errorBox, errorAlert('Anmeldung fehlgeschlagen', 'E-Mail-Adresse oder Passwort ist falsch.'));
        form.elements.password.select();
        form.elements.password.focus();
      } else if (err.fields) showErrors(form, err.fields);
      else mount(errorBox, errorAlert('Anmeldung fehlgeschlagen', err.message));
    }
  });
}

// ---------------------------------------------------------------------------
// Story 1: Registrieren
// ---------------------------------------------------------------------------
export function renderRegistrieren(ctx, main) {
  const next = safeNext(ctx.query.get('weiter'));
  if (getRole() === 'kunde') { navigate(next, { replace: true }); return; }
  setTitle('Registrieren');
  const { form, errorBox } = card(main, {
    title: 'Konto anlegen',
    sub: 'Alle Felder sind Pflichtfelder.',
    iconName: 'feather',
    body: html`
      ${textField('rg-name', 'name', 'Vor- und Nachname', 'name')}
      ${textField('rg-email', 'email', 'E-Mail-Adresse', 'email', 'email')}
      ${passwordField('rg-password', 'password', 'Passwort', 'new-password', `Mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`)}
      ${passwordField('rg-password2', 'password2', 'Passwort wiederholen', 'new-password')}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Konto anlegen</button>
      <p class="hint" style="text-align:center">Schon registriert? <a href="#/anmelden${weiterParam(next)}">Anmelden</a></p>`,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.innerHTML = '';
    const data = {
      name: form.elements.name.value.trim(),
      email: form.elements.email.value.trim(),
      password: form.elements.password.value,
    };
    const errors = {};
    if (!data.name) errors.name = 'Bitte Vor- und Nachnamen angeben.';
    if (!data.email) errors.email = 'Bitte eine E-Mail-Adresse angeben.';
    else if (!isValidEmail(data.email)) errors.email = 'Bitte eine gültige E-Mail-Adresse wie name@beispiel.de angeben.';
    if (data.password.length < MIN_PASSWORD_LENGTH) errors.password = `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
    if (form.elements.password2.value !== data.password) errors.password2 = 'Die beiden Passwörter stimmen nicht überein.';
    if (showErrors(form, errors)) return;

    const reset = busy(form.querySelector('[type="submit"]'), 'Konto wird angelegt …');
    try {
      const res = await api.register(data);
      startSession(res);
      toast('Ihr Konto ist angelegt. Willkommen!', { type: 'success' });
      navigate(next, { replace: true });
    } catch (err) {
      reset();
      if (err.fields) showErrors(form, err.fields);
      mount(errorBox, errorAlert('Registrierung nicht möglich', err.message));
    }
  });
}

// ---------------------------------------------------------------------------
// Story 3: Passwort vergessen → E-Mail mit Link → neues Passwort
// ---------------------------------------------------------------------------
export function renderPasswortVergessen(ctx, main) {
  setTitle('Passwort vergessen');
  const { form, errorBox } = card(main, {
    title: 'Passwort vergessen?',
    sub: 'Wir schicken Ihnen einen Link, mit dem Sie ein neues Passwort festlegen.',
    iconName: 'key',
    body: html`
      ${textField('pv-email', 'email', 'E-Mail-Adresse Ihres Kontos', 'email', 'email')}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Link senden</button>
      <p class="hint" style="text-align:center"><a href="#/anmelden">Zurück zur Anmeldung</a></p>`,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.innerHTML = '';
    const email = form.elements.email.value.trim();
    if (showErrors(form, isValidEmail(email) ? {} : { email: 'Bitte eine gültige E-Mail-Adresse angeben.' })) return;
    const reset = busy(form.querySelector('[type="submit"]'), 'Wird gesendet …');
    try {
      const res = await api.forgotPassword(email);
      mount(form, html`
        <div class="login-orn" aria-hidden="true">${icon('mail', { size: 22, stroke: 1.4 })}</div>
        <h1 class="login-title" tabindex="-1">E-Mail unterwegs</h1>
        <p class="login-sub">${res.message}</p>
        <p class="demo-note">${icon('info', { size: 20 })}<span><strong>Demo-Shop:</strong> Es gibt keinen echten Mailversand. Die E-Mail liegt im Demo-Postfach.</span></p>
        <a class="btn btn-primary btn-lg btn-block" href="#/postfach?email=${encodeURIComponent(email)}">Zum Demo-Postfach</a>
        <p class="hint" style="text-align:center"><a href="#/anmelden">Zurück zur Anmeldung</a></p>`);
      form.querySelector('h1').focus();
    } catch (err) {
      reset();
      mount(errorBox, errorAlert('Das hat nicht geklappt', err.message));
    }
  });
}

export function renderPasswortNeu(ctx, main) {
  setTitle('Neues Passwort');
  const token = ctx.query.get('token') || '';
  const { form, errorBox } = card(main, {
    title: 'Neues Passwort',
    sub: 'Legen Sie ein neues Passwort für Ihr Konto fest.',
    iconName: 'key',
    body: html`
      ${passwordField('pn-password', 'password', 'Neues Passwort', 'new-password', `Mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`)}
      ${passwordField('pn-password2', 'password2', 'Passwort wiederholen', 'new-password')}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Passwort speichern</button>`,
  });
  if (!/^[a-f0-9]{64}$/.test(token)) {
    mount(errorBox, errorAlert('Der Link ist unvollständig.', 'Bitte öffnen Sie den Link aus der E-Mail erneut oder fordern Sie einen neuen an.',
      html`<p><a href="#/passwort-vergessen">Neuen Link anfordern</a></p>`));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.innerHTML = '';
    const password = form.elements.password.value;
    const errors = {};
    if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
    if (form.elements.password2.value !== password) errors.password2 = 'Die beiden Passwörter stimmen nicht überein.';
    if (showErrors(form, errors)) return;
    const reset = busy(form.querySelector('[type="submit"]'), 'Wird gespeichert …');
    try {
      const res = await api.resetPassword(token, password);
      toast(res.message, { type: 'success' });
      navigate('/anmelden', { replace: true });
    } catch (err) {
      reset();
      mount(errorBox, errorAlert('Passwort nicht gespeichert', err.message, html`<p><a href="#/passwort-vergessen">Neuen Link anfordern</a></p>`));
    }
  });
}
