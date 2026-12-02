// Autorinnen und Autoren: „Autor werden“ (Vorstellung + Konto) und Anmeldung.
import { api } from '../../api.js';
import { navigate } from '../../router.js';
import { startSession, getRole } from '../../store.js';
import { html, mount, icon, setTitle, toast, busy, errorAlert } from '../../ui.js';
import { isValidEmail } from '../../format.js';
import { MIN_PASSWORD_LENGTH } from '../../constants.js';
import { passwordField, textField, showErrors, card, wirePasswordToggles } from '../kunde/anmeldung.js';

/** Nur Pfade im Autorenbereich als Rücksprungziel */
const safeAutorNext = (v) => (/^\/autor(\/[^\s]*)?$/.test(String(v || '')) ? String(v) : '/autor');

/** Prüfungen der Vorstellung – gleiche Regeln wie auf dem Server */
export function checkAuthorProfile(data) {
  const errors = {};
  if (!data.name) errors.name = 'Bitte Ihren Namen bzw. Autorennamen angeben.';
  if (data.website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(data.website)) errors.website = 'Bitte eine vollständige Adresse angeben, z. B. https://www.beispiel.de';
  if (data.bio.length < 30) errors.bio = 'Bitte stellen Sie sich in mindestens 30 Zeichen vor.';
  return errors;
}

/** Felder „Über mich“ – auch im Profil des Autorenbereichs benutzt */
export function profileFields(a = {}, prefix = 'aw') {
  return html`
    <div class="field">
      <label class="label" for="${prefix}-name">Name / Autorenname</label>
      <input class="input" id="${prefix}-name" name="name" autocomplete="name" value="${a.name || ''}" required aria-required="true">
    </div>
    <div class="form-grid">
      <div class="field col-3">
        <label class="label" for="${prefix}-city">Wohnort <span class="muted">(freiwillig)</span></label>
        <input class="input" id="${prefix}-city" name="city" autocomplete="address-level2" value="${a.city || ''}">
      </div>
      <div class="field col-3">
        <label class="label" for="${prefix}-website">Webseite <span class="muted">(freiwillig)</span></label>
        <input class="input" id="${prefix}-website" name="website" type="url" inputmode="url" placeholder="https://" value="${a.website || ''}">
      </div>
    </div>
    <div class="field">
      <label class="label" for="${prefix}-bio">Stellen Sie sich vor</label>
      <textarea class="textarea" id="${prefix}-bio" name="bio" rows="6" maxlength="3000" required aria-required="true" aria-describedby="${prefix}-bio-hint">${a.bio || ''}</textarea>
      <p class="hint" id="${prefix}-bio-hint">Wer sind Sie, worüber schreiben Sie, was ist Ihnen wichtig? Mindestens 30 Zeichen. Wird im Shop neben Ihren Büchern gezeigt.</p>
    </div>`;
}

export const readProfile = (form) => Object.fromEntries(['name', 'city', 'website', 'bio'].map((k) => [k, form.elements[k].value.trim()]));

// ---------------------------------------------------------------------------
// Autor werden: So funktioniert's + Registrierung mit Vorstellung
// ---------------------------------------------------------------------------
export function renderAutorWerden(ctx, main) {
  if (getRole() === 'autor') { navigate('/autor', { replace: true }); return; }
  setTitle('Autor werden');
  mount(main, html`
    <div class="container page">
      <div class="join">
        <section class="join-intro" aria-labelledby="join-title">
          <p class="kicker">Für Autorinnen &amp; Autoren</p>
          <h1 class="page-title" id="join-title" tabindex="-1">Ihr Buch in unserem Regal</h1>
          <p class="join-lead">Wir sind eine kleine Familienbuchhandlung und nehmen gern Bücher auf, die zu uns passen –
            auch aus kleinen Verlagen und aus dem Selbstverlag. Stellen Sie sich vor und schicken Sie uns Ihre Anfrage.
            Lena aus unserem Team liest jede Einsendung selbst.</p>
          <ol class="join-steps">
            <li><span class="join-num">1</span><div><strong>Vorstellen</strong><p>Autorenkonto anlegen und ein paar Sätze über sich schreiben.</p></div></li>
            <li><span class="join-num">2</span><div><strong>Buch einreichen</strong><p>Titel, Beschreibung, Leseprobe, Wunschpreis und Auflage angeben.</p></div></li>
            <li><span class="join-num">3</span><div><strong>Antwort bekommen</strong><p>Den Stand sehen Sie jederzeit im Autorenbereich, dazu kommt eine E-Mail.</p></div></li>
            <li><span class="join-num">4</span><div><strong>Im Shop</strong><p>Angenommene Bücher erscheinen mit Ihrer Vorstellung im Sortiment.</p></div></li>
          </ol>
          <p class="hint">Schon registriert? <a href="#/autor/anmelden">Hier anmelden</a> · <a href="#/wer-wir-sind">Wer wir sind</a></p>
        </section>

        <form class="login-card join-card" id="acc-form" novalidate>
          <div class="login-orn" aria-hidden="true">${icon('feather', { size: 22, stroke: 1.4 })}</div>
          <div>
            <h2 class="login-title">Autorenkonto anlegen</h2>
            <p class="login-sub">Ihre Vorstellung können Sie später jederzeit ändern.</p>
          </div>
          <div id="acc-error"></div>
          ${profileFields({}, 'aw')}
          ${textField('aw-email', 'email', 'E-Mail-Adresse', 'email', 'email')}
          ${passwordField('aw-password', 'password', 'Passwort', 'new-password', `Mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`)}
          ${passwordField('aw-password2', 'password2', 'Passwort wiederholen', 'new-password')}
          <button class="btn btn-primary btn-lg btn-block" type="submit">Konto anlegen und vorstellen</button>
        </form>
      </div>
    </div>`);

  const form = main.querySelector('#acc-form');
  const errorBox = form.querySelector('#acc-error');
  wirePasswordToggles(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.innerHTML = '';
    const data = { ...readProfile(form), email: form.elements.email.value.trim(), password: form.elements.password.value };
    const errors = checkAuthorProfile(data);
    if (!data.email) errors.email = 'Bitte eine E-Mail-Adresse angeben.';
    else if (!isValidEmail(data.email)) errors.email = 'Bitte eine gültige E-Mail-Adresse wie name@beispiel.de angeben.';
    if (data.password.length < MIN_PASSWORD_LENGTH) errors.password = `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
    if (form.elements.password2.value !== data.password) errors.password2 = 'Die beiden Passwörter stimmen nicht überein.';
    if (showErrors(form, errors)) return;

    const reset = busy(form.querySelector('[type="submit"]'), 'Konto wird angelegt …');
    try {
      const res = await api.authorRegister(data);
      startSession(res);
      toast(`Willkommen, ${res.author.name}! Jetzt können Sie Ihr erstes Buch einreichen.`, { type: 'success' });
      navigate('/autor/anfrage/neu', { replace: true });
    } catch (err) {
      reset();
      if (err.fields) showErrors(form, err.fields);
      mount(errorBox, errorAlert('Registrierung nicht möglich', err.message));
    }
  });
}

// ---------------------------------------------------------------------------
// Anmelden als Autor
// ---------------------------------------------------------------------------
export function renderAutorAnmelden(ctx, main) {
  const next = safeAutorNext(ctx.query.get('weiter'));
  if (getRole() === 'autor') { navigate(next, { replace: true }); return; }
  setTitle('Anmelden für Autoren');
  const { form, errorBox } = card(main, {
    title: 'Autorenbereich',
    sub: 'Melden Sie sich an, um Ihre Anfragen zu sehen oder ein neues Buch einzureichen.',
    iconName: 'feather',
    body: html`
      ${textField('al-email', 'email', 'E-Mail-Adresse', 'email', 'email')}
      ${passwordField('al-password', 'password', 'Passwort', 'current-password')}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Anmelden</button>
      <p class="demo-note">${icon('info', { size: 20 })}<span><strong>Demo:</strong> autorin@demo.de / autorin123 – oder im Konto-Menü „Zu Autor wechseln“.</span></p>
      <p class="hint" style="text-align:center">Noch kein Autorenkonto? <a href="#/autor-werden">Jetzt vorstellen</a></p>`,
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
      const res = await api.authorLogin(email, password);
      startSession(res);
      toast(`Willkommen zurück, ${res.author.name}!`, { type: 'success' });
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
