// E-Mail-Versand. Ein lokaler Schul-Shop hat keinen Mailserver: Jede Mail wird in der
// Datenbank (Tabelle mails) abgelegt, in der Serverkonsole angekündigt und ist im
// Demo-Postfach des Shops (#/postfach) lesbar. Für echten Versand würde man hier z. B.
// einen SMTP-Dienst anbinden – die Aufrufer bleiben gleich.
import crypto from 'node:crypto';
import { mailRepository } from '../repositories/index.js';
import { badRequest } from './errors.js';
import { EMAIL_RE } from './validation.js';

// Zeitstempel streng steigend, damit die Reihenfolge im Postfach eindeutig ist
let lastTime = 0;

export async function sendMail({ to, subject, text }) {
  lastTime = Math.max(Date.now(), lastTime + 1);
  const mail = {
    id: 'e_' + crypto.randomBytes(5).toString('hex'),
    recipient: String(to).trim().toLowerCase(),
    subject: String(subject).slice(0, 200),
    body: String(text),
    createdAt: new Date(lastTime).toISOString(),
  };
  await mailRepository.create(mail);
  console.log(`[E-Mail] an ${mail.recipient}: ${mail.subject}`);
  return mail;
}

/** Postfach einer Adresse, neueste zuerst. */
export async function mailsFor(email) {
  const addr = String(email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(addr)) throw badRequest('Bitte eine gültige E-Mail-Adresse angeben.', { email: 'Ungültige E-Mail-Adresse.' });
  const list = await mailRepository.findAll({ recipient: addr });
  return list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)));
}
