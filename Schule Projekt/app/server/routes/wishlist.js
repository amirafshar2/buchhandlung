// /api/merkliste – Merkliste des angemeldeten Kunden (Story 20).
import { sendJson, sendNoContent, readJsonBody } from '../http/helpers.js';
import * as wishlist from '../services/wishlistService.js';

export function register(router) {
  router.get('/api/merkliste', async ({ res, session }) => sendJson(res, 200, await wishlist.listWishlist(session.customerId)), { kunde: true });
  router.post('/api/merkliste', async ({ req, res, session }) => {
    const body = await readJsonBody(req);
    const { created, entry } = await wishlist.addToWishlist(session.customerId, body?.bookId);
    sendJson(res, created ? 201 : 200, { bookId: entry.bookId, addedAt: entry.createdAt });
  }, { kunde: true });
  router.delete('/api/merkliste/:bookId', async ({ res, params, session }) => {
    await wishlist.removeFromWishlist(session.customerId, params.bookId);
    sendNoContent(res);
  }, { kunde: true });
}
