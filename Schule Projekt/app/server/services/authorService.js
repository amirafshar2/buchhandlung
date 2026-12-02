// Autorenkonten: Autorinnen und Autoren registrieren sich, stellen sich vor (Profil)
// und reichen danach Bücher ein (siehe authorRequestService.js).
import crypto from 'node:crypto';
import { authorRepository, authorRequestRepository, bookRepository } from '../repositories/index.js';
import { MIN_PASSWORD_LENGTH, ADMIN_OHNE_PASSWORT } from '../config.js';
import { validateRegistration, validateAuthorProfile } from './validation.js';
import { badRequest, notFound, HttpError } from './errors.js';
import { hashPassword, verifyPassword, createSession } from './authService.js';
import { sendMail } from './mailService.js';
import { withLock } from './lock.js';

const AUTHOR_LOCK = 'authors';

/** Demo-Autorin für den Ein-Klick-Wechsel „Zu Autor wechseln“ (wie Gast → Admin). */
export const DEMO_AUTHOR = Object.freeze({
  id: 'a_demo',
  name: 'Clara Wendt',
  email: 'autorin@demo.de',
  password: 'autorin123',
  city: 'Freiburg im Breisgau',
  website: '',
  bio: 'Ich schreibe Erzählungen über kleine Orte und große Erinnerungen. Nach zwanzig Jahren als '
    + 'Lehrerin für Deutsch und Geschichte erscheint jetzt mein erster Roman im Selbstverlag – '
    + 'gedruckt in einer kleinen Auflage, fadengeheftet und in Leinen gebunden.',
});

/** Was der Autor selbst (und der Admin) sieht – ohne Passwort-Hash. */
export function ownAuthor(a) {
  return { id: a.id, name: a.name, email: a.email, city: a.city || '', website: a.website || '', bio: a.bio || '', createdAt: a.createdAt };
}

/** Öffentliche Vorstellung im Shop – ohne E-Mail-Adresse. */
export function publicAuthor(a) {
  return { id: a.id, name: a.name, city: a.city || '', website: a.website || '', bio: a.bio || '' };
}

async function findByEmail(email) {
  const [found] = await authorRepository.findAll({ email: String(email).trim().toLowerCase() });
  return found || null;
}

export async function getAuthor(id) {
  const a = id ? await authorRepository.findById(id) : null;
  if (!a) throw notFound('Autorenkonto nicht gefunden.');
  return a;
}

function emailTaken() {
  return new HttpError(409, 'Mit dieser E-Mail-Adresse gibt es bereits ein Autorenkonto.', { email: 'Diese E-Mail-Adresse ist schon registriert.' });
}

/** Autorenkonto anlegen: Zugangsdaten + Vorstellung in einem Schritt. */
export async function registerAuthor(input) {
  const account = validateRegistration(input, MIN_PASSWORD_LENGTH);
  const profile = validateAuthorProfile(input);
  const errors = { ...profile.errors, ...account.errors };
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const passwordHash = await hashPassword(account.value.password);

  const author = await withLock(AUTHOR_LOCK, async () => {
    if (await findByEmail(account.value.email)) throw emailTaken();
    const now = new Date().toISOString();
    try {
      return await authorRepository.create({
        id: 'a_' + crypto.randomBytes(4).toString('hex'),
        ...profile.value, email: account.value.email, passwordHash, createdAt: now, updatedAt: now,
      });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') throw emailTaken();
      throw err;
    }
  });

  await sendMail({
    to: author.email,
    subject: 'Willkommen als Autorin / Autor bei Bücher der besonderen Art',
    text: `Hallo ${author.name},\n\nschön, dass Sie sich bei uns vorstellen! Ihr Autorenkonto ist eingerichtet.\n\n`
      + 'Im Autorenbereich können Sie jetzt ein Buch einreichen. Wir lesen jede Anfrage selbst und melden uns, '
      + 'sobald wir entschieden haben.\n\nHerzliche Grüße\nFamilie Lehmann',
  });
  const token = await createSession('autor', null, author.id);
  return { token, role: 'autor', author: ownAuthor(author) };
}

export async function loginAuthor(input) {
  const email = String(input?.email ?? '').trim().toLowerCase();
  const password = typeof input?.password === 'string' ? input.password : '';
  if (!email || !password) {
    const fields = {};
    if (!email) fields.email = 'Bitte die E-Mail-Adresse angeben.';
    if (!password) fields.password = 'Bitte das Passwort angeben.';
    throw badRequest('Bitte E-Mail und Passwort eingeben.', fields);
  }
  const author = await findByEmail(email);
  const ok = author ? await verifyPassword(password, author.passwordHash) : await hashPassword(password).then(() => false);
  if (!ok) throw new HttpError(401, 'E-Mail-Adresse oder Passwort ist falsch.', { password: 'E-Mail-Adresse oder Passwort ist falsch.' });
  const token = await createSession('autor', null, author.id);
  return { token, role: 'autor', author: ownAuthor(author) };
}

/** Vorstellung bearbeiten (Name, Ort, Webseite, Biografie). */
export async function updateAuthorProfile(authorId, input) {
  const { value, errors } = validateAuthorProfile(input);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const updated = await authorRepository.update(authorId, { ...value, updatedAt: new Date().toISOString() });
  if (!updated) throw notFound('Autorenkonto nicht gefunden.');
  // Bereits aufgenommene Bücher tragen den Autorennamen – mitziehen
  for (const r of await authorRequestRepository.findAll({ authorId, status: 'angenommen' })) {
    if (r.bookId && await bookRepository.findById(r.bookId)) {
      await bookRepository.update(r.bookId, { author: updated.name, updatedAt: new Date().toISOString() });
    }
  }
  return ownAuthor(updated);
}

/** Ein-Klick-Wechsel zur Demo-Autorin (nur wenn der Rollenwechsel ohne Passwort erlaubt ist). */
export async function switchToDemoAuthor() {
  if (!ADMIN_OHNE_PASSWORT) return null;
  const author = await ensureDemoAuthor();
  const token = await createSession('autor', null, author.id);
  return { token, role: 'autor', author: ownAuthor(author) };
}

/**
 * Demo-Autorin beim Start anlegen (einmalig) – samt einer offenen Anfrage,
 * damit Admin und Autorenbereich sofort etwas zum Ausprobieren haben.
 */
export async function ensureDemoAuthor() {
  return withLock(AUTHOR_LOCK, async () => {
    const existing = await authorRepository.findById(DEMO_AUTHOR.id) || await findByEmail(DEMO_AUTHOR.email);
    if (existing) return existing;
    const now = new Date().toISOString();
    const { password, ...data } = DEMO_AUTHOR;
    const author = await authorRepository.create({ ...data, passwordHash: await hashPassword(password), createdAt: now, updatedAt: now });
    await authorRequestRepository.create({
      id: 'r_demo', number: `ANF-${new Date().getFullYear()}-00001`, authorId: author.id,
      title: 'Die Uhrmacherin von Staufen', category: 'Literatur', isbn: '',
      description: 'Ein Roman über eine Uhrmacherin im Breisgau der Nachkriegszeit, die in der Werkstatt ihres Vaters '
        + 'die Zeit anhält – und dabei die Geschichte ihrer Familie neu zusammensetzt.',
      sample: 'Das Ticken war das Erste, was Marie jeden Morgen hörte, noch bevor die Glocken von St. Martin schlugen. '
        + 'Hundertzwölf Uhren hingen an den Wänden der Werkstatt, und keine von ihnen ging richtig.',
      message: 'Ich würde mich sehr freuen, wenn mein Buch neben Ihren Leinenbänden stehen dürfte.',
      priceCents: 2400, copies: 40, status: 'eingereicht', adminNote: '', bookId: null,
      createdAt: now, updatedAt: now, reviewedAt: null, decidedAt: null,
    });
    return author;
  });
}

// ---------------------------------------------------------------------------
// Öffentlich: „Unsere Autorinnen und Autoren“ – nur wer schon ein Buch im Shop hat
// ---------------------------------------------------------------------------
async function publishedBooksOf(authorId) {
  const books = [];
  for (const r of await authorRequestRepository.findAll({ authorId, status: 'angenommen' })) {
    const book = r.bookId ? await bookRepository.findById(r.bookId) : null;
    if (book) books.push(book);
  }
  return books;
}

export async function listPublicAuthors() {
  const out = [];
  for (const a of await authorRepository.findAll()) {
    const books = await publishedBooksOf(a.id);
    if (books.length) out.push({ ...publicAuthor(a), books });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name, 'de'));
}

export async function getPublicAuthor(id) {
  const a = await authorRepository.findById(id);
  const books = a ? await publishedBooksOf(a.id) : [];
  if (!a || !books.length) throw notFound('Diese Autorin bzw. diesen Autor gibt es (noch) nicht im Shop.');
  return { ...publicAuthor(a), books };
}

/** Zu einem Buch die vorgestellte Autorin bzw. den Autor finden (für die Buchseite). */
export async function authorOfBook(bookId) {
  const [r] = await authorRequestRepository.findAll({ bookId, status: 'angenommen' });
  const a = r ? await authorRepository.findById(r.authorId) : null;
  return a ? publicAuthor(a) : null;
}
