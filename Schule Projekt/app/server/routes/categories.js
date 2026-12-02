// /api/categories – Fächer mit Anzahl Bücher.
import { sendJson } from '../http/helpers.js';
import { listCategories } from '../services/bookService.js';

export function register(router) {
  router.get('/api/categories', async ({ res }) => sendJson(res, 200, await listCategories()));
}
