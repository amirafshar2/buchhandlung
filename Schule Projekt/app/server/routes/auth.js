// /api/auth – Admin-Anmeldung, Abmeldung (Kunde und Admin), aktuelle Rolle.
import { sendJson, sendNoContent, sendError, readJsonBody } from '../http/helpers.js';
import * as auth from '../services/authService.js';
import { customerRepository, authorRepository, storageLabel } from '../repositories/index.js';
import { publicCustomer } from '../services/customerService.js';
import { ownAuthor } from '../services/authorService.js';
import { VERSION, DB } from '../config.js';

export function register(router) {
  router.post('/api/auth/login', async ({ req, res }) => {
    const body = await readJsonBody(req);
    const token = await auth.adminLogin(body?.password);
    if (!token) return sendError(res, 401, 'Falsches Passwort.', { password: 'Das Passwort stimmt nicht.' });
    sendJson(res, 200, { token, role: 'admin' });
  });
  // Ein-Klick-Wechsel Gast → Admin (ohne Passwort, abschaltbar über config.json)
  router.post('/api/auth/wechseln', async ({ res }) => {
    const token = await auth.switchToAdmin();
    if (!token) return sendError(res, 403, 'Der Wechsel ohne Passwort ist abgeschaltet. Bitte mit Passwort anmelden.');
    sendJson(res, 200, { token, role: 'admin' });
  });
  // Abmelden – für Kunden und Admin; ohne gültige Sitzung einfach 204
  router.post('/api/auth/logout', async ({ req, res }) => {
    await auth.logout(auth.tokenFromRequest(req));
    sendNoContent(res);
  });
  // Version, Speicherart und Einstellungen für die Oberfläche
  router.get('/api/info', async ({ res }) => sendJson(res, 200, {
    version: VERSION, adminOhnePasswort: auth.switchAllowed(), datenbank: DB.typ, speicher: storageLabel,
  }));
  router.get('/api/auth/me', async ({ res, session }) => {
    const out = { role: session.role, adminOhnePasswort: auth.switchAllowed() };
    if (session.role === 'kunde') {
      const c = await customerRepository.findById(session.customerId);
      if (c) out.kunde = publicCustomer(c);
      else out.role = 'gast';
    }
    if (session.role === 'autor') {
      const a = await authorRepository.findById(session.authorId);
      if (a) out.autor = ownAuthor(a);
      else out.role = 'gast';
    }
    sendJson(res, 200, out);
  });
}
