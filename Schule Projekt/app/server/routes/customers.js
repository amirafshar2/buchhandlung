// /api/kunden – Registrieren, Anmelden, Passwort vergessen, Konto und Bestellungen des Kunden.
// /api/postfach – Demo-Postfach (ersetzt einen echten Mailserver).
import { sendJson, readJsonBody } from '../http/helpers.js';
import * as customers from '../services/customerService.js';
import * as orders from '../services/orderService.js';
import { mailsFor } from '../services/mailService.js';
import { PORT } from '../config.js';

/** Adresse des Shops für Links in E-Mails – nur lokale Hosts übernehmen. */
function baseUrl(req) {
  const host = String(req.headers.host || '');
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) ? `http://${host}` : `http://localhost:${PORT}`;
}

export function register(router) {
  router.post('/api/kunden/registrieren', async ({ req, res }) => sendJson(res, 201, await customers.register(await readJsonBody(req))));
  router.post('/api/kunden/anmelden', async ({ req, res }) => sendJson(res, 200, await customers.login(await readJsonBody(req))));
  router.post('/api/kunden/passwort-vergessen', async ({ req, res }) => {
    const body = await readJsonBody(req);
    sendJson(res, 200, await customers.forgotPassword(body?.email, baseUrl(req)));
  });
  router.post('/api/kunden/passwort-neu', async ({ req, res }) => {
    const body = await readJsonBody(req);
    sendJson(res, 200, await customers.resetPassword(body?.token, body?.password));
  });

  // Eigenes Konto
  router.get('/api/kunden/ich', async ({ res, session }) => {
    sendJson(res, 200, customers.publicCustomer(await customers.getCustomer(session.customerId)));
  }, { kunde: true });
  router.put('/api/kunden/ich', async ({ req, res, session }) => {
    sendJson(res, 200, await customers.updateProfile(session.customerId, await readJsonBody(req)));
  }, { kunde: true });
  router.get('/api/kunden/ich/bestellungen', async ({ res, session }) => {
    sendJson(res, 200, await orders.listCustomerOrders(session.customerId));
  }, { kunde: true });
  router.get('/api/kunden/ich/bestellungen/:nummer', async ({ res, params, session }) => {
    sendJson(res, 200, await orders.getCustomerOrder(session.customerId, params.nummer));
  }, { kunde: true });

  router.get('/api/postfach', async ({ res, query }) => sendJson(res, 200, await mailsFor(query.email)));
}
