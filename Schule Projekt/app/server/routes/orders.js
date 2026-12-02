// /api/orders und /api/stats – Routen sprechen nur mit dem orderService.
import { sendJson, readJsonBody } from '../http/helpers.js';
import * as orders from '../services/orderService.js';
import { countOpenRequests } from '../services/authorRequestService.js';

export function register(router) {
  // Bestellen nur mit Kundenkonto (Story 1: „damit ich Bücher bestellen kann“)
  router.post('/api/orders', async ({ req, res, session }) => {
    sendJson(res, 201, await orders.createOrder(await readJsonBody(req), session.customerId));
  }, { kunde: true });
  router.get('/api/orders', async ({ res }) => sendJson(res, 200, await orders.listOrders()), { admin: true });
  router.patch('/api/orders/:id', async ({ req, res, params }) => {
    const body = await readJsonBody(req);
    sendJson(res, 200, await orders.updateOrderStatus(params.id, body?.status));
  }, { admin: true });
  router.get('/api/stats', async ({ res }) => sendJson(res, 200, { ...(await orders.getStats()), openRequests: await countOpenRequests() }), { admin: true });
}
