// /api/autoren – Autorenkonto (Registrieren, Anmelden, Vorstellung), Anfragen an den Shop,
// öffentliche Autorenseiten. /api/anfragen – Prüfung der Anfragen durch den Admin.
import { sendJson, sendError, readJsonBody } from '../http/helpers.js';
import * as authors from '../services/authorService.js';
import * as requests from '../services/authorRequestService.js';

export function register(router) {
  // Konto
  router.post('/api/autoren/registrieren', async ({ req, res }) => sendJson(res, 201, await authors.registerAuthor(await readJsonBody(req))));
  router.post('/api/autoren/anmelden', async ({ req, res }) => sendJson(res, 200, await authors.loginAuthor(await readJsonBody(req))));
  router.post('/api/autoren/wechseln', async ({ res }) => {
    const result = await authors.switchToDemoAuthor();
    if (!result) return sendError(res, 403, 'Der Wechsel ohne Passwort ist abgeschaltet. Bitte mit dem Autorenkonto anmelden.');
    sendJson(res, 200, result);
  });

  // Eigenes Profil (Vorstellung)
  router.get('/api/autoren/ich', async ({ res, session }) => {
    sendJson(res, 200, authors.ownAuthor(await authors.getAuthor(session.authorId)));
  }, { autor: true });
  router.put('/api/autoren/ich', async ({ req, res, session }) => {
    sendJson(res, 200, await authors.updateAuthorProfile(session.authorId, await readJsonBody(req)));
  }, { autor: true });

  // Eigene Anfragen
  router.get('/api/autoren/ich/anfragen', async ({ res, session }) => {
    sendJson(res, 200, await requests.listOwnRequests(session.authorId));
  }, { autor: true });
  router.post('/api/autoren/ich/anfragen', async ({ req, res, session }) => {
    sendJson(res, 201, await requests.createRequest(session.authorId, await readJsonBody(req)));
  }, { autor: true });
  router.get('/api/autoren/ich/anfragen/:nummer', async ({ res, params, session }) => {
    sendJson(res, 200, await requests.getOwnRequest(session.authorId, params.nummer));
  }, { autor: true });
  router.post('/api/autoren/ich/anfragen/:nummer/zurueckziehen', async ({ res, params, session }) => {
    sendJson(res, 200, await requests.withdrawRequest(session.authorId, params.nummer));
  }, { autor: true });

  // Öffentlich: Autoren mit Büchern im Shop
  router.get('/api/autoren', async ({ res }) => sendJson(res, 200, await authors.listPublicAuthors()));
  router.get('/api/autoren/:id', async ({ res, params }) => sendJson(res, 200, await authors.getPublicAuthor(params.id)));

  // Admin: Anfragen prüfen
  router.get('/api/anfragen', async ({ res }) => sendJson(res, 200, await requests.listAllRequests()), { admin: true });
  router.patch('/api/anfragen/:id', async ({ req, res, params }) => {
    sendJson(res, 200, await requests.decideRequest(params.id, await readJsonBody(req)));
  }, { admin: true });
}
