// POST /api/uploads { filename, dataUrl } → { url }
import { sendJson, readJsonBody } from '../http/helpers.js';
import { saveDataUrl } from '../services/uploadService.js';

export function register(router) {
  router.post('/api/uploads', async ({ req, res }) => {
    const body = await readJsonBody(req);
    sendJson(res, 201, await saveDataUrl(body?.filename, body?.dataUrl));
  }, { admin: true });
}
