// Kundenkonten: Registrieren (Story 1), Anmelden (2), Passwort zurücksetzen (3),
// Adresse im Konto speichern (13).
import crypto from 'node:crypto';
import { customerRepository, passwordResetRepository } from '../repositories/index.js';
import { MIN_PASSWORD_LENGTH, RESET_TTL_MS } from '../config.js';
import { validateRegistration, validateAddress, checkPassword, EMAIL_RE } from './validation.js';
import { badRequest, notFound, HttpError } from './errors.js';
import { hashPassword, verifyPassword, createSession, logoutCustomerEverywhere, sha256 } from './authService.js';
import { sendMail } from './mailService.js';
import { withLock } from './lock.js';

const CUSTOMER_LOCK = 'customers';

/** Öffentliche Sicht auf ein Konto (ohne Passwort-Hash). */
export function publicCustomer(c) {
  return { id: c.id, name: c.name, email: c.email, street: c.street || '', zip: c.zip || '', city: c.city || '', createdAt: c.createdAt };
}

async function findByEmail(email) {
  const [found] = await customerRepository.findAll({ email: String(email).trim().toLowerCase() });
  return found || null;
}

export async function getCustomer(id) {
  const c = id ? await customerRepository.findById(id) : null;
  if (!c) throw notFound('Kundenkonto nicht gefunden.');
  return c;
}

/** Story 1: Konto anlegen. E-Mail darf nur einmal vorkommen. */
export async function register(input) {
  const { value, errors } = validateRegistration(input, MIN_PASSWORD_LENGTH);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const passwordHash = await hashPassword(value.password);

  const customer = await withLock(CUSTOMER_LOCK, async () => {
    if (await findByEmail(value.email)) throw emailTaken();
    const now = new Date().toISOString();
    const c = {
      id: 'k_' + crypto.randomBytes(4).toString('hex'),
      name: value.name, email: value.email, passwordHash,
      street: '', zip: '', city: '', createdAt: now, updatedAt: now,
    };
    try {
      return await customerRepository.create(c);
    } catch (err) {
      // Datenbank meldet doppelte E-Mail (UNIQUE-Index), z. B. bei zwei Servern
      if (err.code === 'ER_DUP_ENTRY') throw emailTaken();
      throw err;
    }
  });

  await sendMail({
    to: customer.email,
    subject: 'Willkommen bei Bücher der besonderen Art',
    text: `Hallo ${customer.name},\n\nIhr Kundenkonto wurde erfolgreich erstellt. Sie können sich ab sofort mit ${customer.email} anmelden und Bücher bestellen.\n\nViel Freude beim Stöbern!`,
  });
  const token = await createSession('kunde', customer.id);
  return { token, role: 'kunde', customer: publicCustomer(customer) };
}

function emailTaken() {
  return new HttpError(409, 'Mit dieser E-Mail-Adresse gibt es bereits ein Konto.', { email: 'Diese E-Mail-Adresse ist schon registriert.' });
}

/** Story 2: Anmeldung mit E-Mail und Passwort. */
export async function login(input) {
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!email || !password) {
    const fields = {};
    if (!email) fields.email = 'Bitte die E-Mail-Adresse angeben.';
    if (!password) fields.password = 'Bitte das Passwort angeben.';
    throw badRequest('Bitte E-Mail und Passwort eingeben.', fields);
  }
  const customer = await findByEmail(email);
  // Gleiche Meldung für „unbekannt“ und „falsches Passwort“ – verrät nicht, wer Kunde ist
  const ok = customer ? await verifyPassword(password, customer.passwordHash) : await hashPassword(password).then(() => false);
  if (!ok) throw new HttpError(401, 'E-Mail-Adresse oder Passwort ist falsch.', { password: 'E-Mail-Adresse oder Passwort ist falsch.' });
  const token = await createSession('kunde', customer.id);
  return { token, role: 'kunde', customer: publicCustomer(customer) };
}

/** Story 13: Name und Adresse im Konto speichern. */
export async function updateProfile(customerId, input) {
  const { value, errors } = validateAddress(input, { required: false });
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const updated = await customerRepository.update(customerId, { ...value, updatedAt: new Date().toISOString() });
  if (!updated) throw notFound('Kundenkonto nicht gefunden.');
  return publicCustomer(updated);
}

/**
 * Story 3, Schritt 1: Link zum Zurücksetzen per E-Mail verschicken.
 * Antwortet immer gleich – egal ob es die Adresse gibt (schützt die Kundenliste).
 */
export async function forgotPassword(email, baseUrl) {
  const addr = String(email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(addr)) throw badRequest('Bitte eine gültige E-Mail-Adresse angeben.', { email: 'Ungültige E-Mail-Adresse.' });
  const customer = await findByEmail(addr);
  if (customer) {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    await passwordResetRepository.create({
      id: sha256(token), customerId: customer.id,
      expiresAt: new Date(now + RESET_TTL_MS).toISOString(), usedAt: null, createdAt: new Date(now).toISOString(),
    });
    await sendMail({
      to: customer.email,
      subject: 'Passwort zurücksetzen',
      text: `Hallo ${customer.name},\n\nSie haben ein neues Passwort angefordert. Öffnen Sie diesen Link, um es festzulegen (1 Stunde gültig):\n\n${baseUrl}/#/passwort-neu?token=${token}\n\nFalls Sie das nicht waren, ignorieren Sie diese E-Mail einfach.`,
    });
  }
  return { ok: true, message: 'Falls ein Konto zu dieser Adresse existiert, haben wir eine E-Mail mit einem Link zum Zurücksetzen geschickt.' };
}

/** Story 3, Schritt 2: neues Passwort speichern. */
export async function resetPassword(token, password) {
  const pwError = checkPassword(password, MIN_PASSWORD_LENGTH);
  if (pwError) throw badRequest(pwError, { password: pwError });
  const entry = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
    ? await passwordResetRepository.findById(sha256(token)) : null;
  if (!entry || entry.usedAt || new Date(entry.expiresAt).getTime() <= Date.now()) {
    throw badRequest('Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an.');
  }
  const passwordHash = await hashPassword(password);
  await passwordResetRepository.update(entry.id, { usedAt: new Date().toISOString() });
  const updated = await customerRepository.update(entry.customerId, { passwordHash, updatedAt: new Date().toISOString() });
  if (!updated) throw notFound('Kundenkonto nicht gefunden.');
  await logoutCustomerEverywhere(updated.id);
  return { ok: true, message: 'Ihr neues Passwort ist gespeichert. Sie können sich jetzt anmelden.' };
}
