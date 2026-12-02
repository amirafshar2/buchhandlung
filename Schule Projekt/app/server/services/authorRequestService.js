// Anfragen der Autoren: „Nimmt der Shop mein Buch auf?“
// Ablauf: Autor reicht ein → Admin setzt „in Prüfung“ → Admin nimmt an (Buch wird angelegt)
// oder lehnt mit Begründung ab. Der Autor kann offene Anfragen zurückziehen.
// Bei jedem Schritt bekommt der Autor eine E-Mail (Demo-Postfach).
import crypto from 'node:crypto';
import { authorRequestRepository, authorRepository, bookRepository } from '../repositories/index.js';
import { validateAuthorRequest, REQUEST_OPEN } from './validation.js';
import { badRequest, notFound, HttpError } from './errors.js';
import { createBook } from './bookService.js';
import { ownAuthor } from './authorService.js';
import { sendMail } from './mailService.js';
import { withLock } from './lock.js';

const LOCK = 'author-requests';

const newest = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.number).localeCompare(String(a.number));

async function nextNumber(year) {
  const prefix = `ANF-${year}-`;
  const list = await authorRequestRepository.findAll((r) => typeof r.number === 'string' && r.number.startsWith(prefix));
  const max = list.reduce((m, r) => Math.max(m, parseInt(r.number.slice(prefix.length), 10) || 0), 0);
  return prefix + String(max + 1).padStart(5, '0');
}

/** Ablauf für die Statusleiste im Autorenbereich */
function timeline(r) {
  const decided = r.status === 'angenommen' || r.status === 'abgelehnt';
  const steps = [
    { key: 'eingereicht', label: 'Eingereicht', at: r.createdAt, done: true },
    { key: 'in Prüfung', label: 'In Prüfung', at: r.reviewedAt, done: !!r.reviewedAt || decided },
  ];
  if (r.status === 'zurückgezogen') steps.push({ key: 'zurückgezogen', label: 'Zurückgezogen', at: r.decidedAt, done: true });
  else if (r.status === 'abgelehnt') steps.push({ key: 'abgelehnt', label: 'Abgelehnt', at: r.decidedAt, done: true });
  else steps.push({ key: 'angenommen', label: 'Angenommen – im Shop', at: r.decidedAt, done: r.status === 'angenommen' });
  const current = steps.filter((s) => s.done).pop();
  return steps.map((s) => ({ ...s, at: s.at || null, current: s === current }));
}

/** Anfrage mit Buch (falls aufgenommen) und Statusleiste */
async function withDetails(r) {
  const book = r.bookId ? await bookRepository.findById(r.bookId) : null;
  return { ...r, book: book ? { id: book.id, title: book.title, stock: book.stock, priceCents: book.priceCents } : null, timeline: timeline(r) };
}

// ---------------------------------------------------------------------------
// Autor
// ---------------------------------------------------------------------------
export async function createRequest(authorId, input) {
  const { value, errors } = validateAuthorRequest(input);
  if (Object.keys(errors).length) throw badRequest('Bitte die markierten Felder prüfen.', errors);
  const author = await authorRepository.findById(authorId);
  if (!author) throw notFound('Autorenkonto nicht gefunden.');
  const request = await withLock(LOCK, async () => {
    const now = new Date();
    return authorRequestRepository.create({
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      number: await nextNumber(now.getFullYear()),
      authorId, ...value, status: 'eingereicht', adminNote: '', bookId: null,
      createdAt: now.toISOString(), updatedAt: now.toISOString(), reviewedAt: null, decidedAt: null,
    });
  });
  await sendMail({
    to: author.email,
    subject: `Ihre Anfrage ${request.number} ist eingegangen`,
    text: `Hallo ${author.name},\n\nvielen Dank für Ihre Anfrage zu „${request.title}“ (Nummer ${request.number}).\n\n`
      + 'Wir lesen Beschreibung und Leseprobe in Ruhe und melden uns, sobald wir entschieden haben. '
      + 'Den aktuellen Stand sehen Sie jederzeit im Autorenbereich unter „Meine Anfragen“.\n\nHerzliche Grüße\nFamilie Lehmann',
  });
  return withDetails(request);
}

export async function listOwnRequests(authorId) {
  const list = (await authorRequestRepository.findAll({ authorId })).sort(newest);
  return Promise.all(list.map(withDetails));
}

async function findOwn(authorId, number) {
  const [r] = await authorRequestRepository.findAll({ authorId, number: String(number) });
  if (!r) throw notFound('Diese Anfrage gibt es in Ihrem Konto nicht.');
  return r;
}

export async function getOwnRequest(authorId, number) {
  return withDetails(await findOwn(authorId, number));
}

/** Offene Anfrage zurückziehen */
export async function withdrawRequest(authorId, number) {
  return withLock(LOCK, async () => {
    const r = await findOwn(authorId, number);
    if (!REQUEST_OPEN.includes(r.status)) throw new HttpError(409, 'Über diese Anfrage wurde schon entschieden – sie kann nicht mehr zurückgezogen werden.');
    const now = new Date().toISOString();
    return withDetails(await authorRequestRepository.update(r.id, { status: 'zurückgezogen', updatedAt: now, decidedAt: now }));
  });
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
export async function listAllRequests() {
  const list = (await authorRequestRepository.findAll()).sort(newest);
  const authors = new Map((await authorRepository.findAll()).map((a) => [a.id, ownAuthor(a)]));
  return Promise.all(list.map(async (r) => ({ ...(await withDetails(r)), author: authors.get(r.authorId) || null })));
}

export async function countOpenRequests() {
  return (await authorRequestRepository.findAll((r) => REQUEST_OPEN.includes(r.status))).length;
}

/**
 * Admin entscheidet: input.status = 'in Prüfung' | 'angenommen' | 'abgelehnt'.
 * Bei „angenommen“ wird das Buch angelegt; Preis, Bestand, Fach und ISBN dürfen dabei
 * gegenüber dem Vorschlag des Autors angepasst werden (input.book).
 * Bei „abgelehnt“ ist eine kurze Begründung Pflicht (input.note).
 */
export async function decideRequest(id, input) {
  const status = String(input?.status ?? '');
  const note = String(input?.note ?? '').trim().slice(0, 2000);
  if (!['in Prüfung', 'angenommen', 'abgelehnt'].includes(status)) {
    throw badRequest('Ungültiger Status. Erlaubt: in Prüfung, angenommen, abgelehnt.', { status: 'Ungültiger Status.' });
  }
  if (status === 'abgelehnt' && note.length < 5) {
    throw badRequest('Bitte eine kurze Begründung für die Autorin bzw. den Autor angeben.', { note: 'Begründung fehlt.' });
  }

  const { request, author } = await withLock(LOCK, async () => {
    const r = await authorRequestRepository.findById(id);
    if (!r) throw notFound('Anfrage nicht gefunden.');
    if (!REQUEST_OPEN.includes(r.status)) throw new HttpError(409, `Die Anfrage ist bereits „${r.status}“ und kann nicht mehr geändert werden.`);
    if (status === 'in Prüfung' && r.status === 'in Prüfung') throw new HttpError(409, 'Die Anfrage ist bereits in Prüfung.');
    const a = await authorRepository.findById(r.authorId);
    const now = new Date().toISOString();
    const patch = { status, adminNote: note, updatedAt: now };
    if (status === 'in Prüfung') patch.reviewedAt = now;
    else {
      patch.decidedAt = now;
      if (!r.reviewedAt) patch.reviewedAt = now;
    }
    if (status === 'angenommen') {
      const b = input?.book && typeof input.book === 'object' ? input.book : {};
      const book = await createBook({
        title: r.title,
        author: a?.name || 'Unbekannt',
        category: b.category ?? r.category,
        isbn: b.isbn ?? r.isbn,
        priceCents: b.priceCents ?? r.priceCents,
        stock: b.stock ?? r.copies,
        description: r.description,
      });
      patch.bookId = book.id;
    }
    return { request: await authorRequestRepository.update(r.id, patch), author: a };
  });

  if (author) await sendMail(decisionMail(request, author));
  return { ...(await withDetails(request)), author: author ? ownAuthor(author) : null };
}

function decisionMail(r, a) {
  const hallo = `Hallo ${a.name},\n\n`;
  const gruss = '\n\nHerzliche Grüße\nFamilie Lehmann';
  const notiz = r.adminNote ? `\n\nUnsere Anmerkung:\n${r.adminNote}` : '';
  if (r.status === 'in Prüfung') {
    return { to: a.email, subject: `Anfrage ${r.number}: wir lesen gerade`, text: `${hallo}Ihre Anfrage zu „${r.title}“ liegt jetzt auf unserem Lesetisch und wird geprüft.${notiz}${gruss}` };
  }
  if (r.status === 'angenommen') {
    return { to: a.email, subject: `Anfrage ${r.number}: Ihr Buch kommt ins Sortiment!`, text: `${hallo}wir freuen uns sehr: „${r.title}“ ist ab sofort bei uns im Shop erhältlich. Ihre Vorstellung erscheint auf der Buchseite und unter „Unsere Autoren“.${notiz}${gruss}` };
  }
  return { to: a.email, subject: `Anfrage ${r.number}: unsere Entscheidung`, text: `${hallo}vielen Dank, dass Sie uns „${r.title}“ anvertraut haben. Leider können wir das Buch derzeit nicht ins Sortiment aufnehmen.${notiz}${gruss}` };
}
