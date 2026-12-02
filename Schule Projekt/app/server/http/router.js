// Minimaler Router: Muster wie "/api/books/:id", Methoden-Abgleich, 404/405 als JSON.
// Jede Route bekommt die Sitzung der Anfrage (session.role: gast | kunde | admin).
import { sendError } from './helpers.js';
import { HttpError } from '../services/errors.js';
import { sessionOf } from '../services/authService.js';

export class Router {
  constructor() {
    this.routes = [];
  }

  /** options.admin / .kunde / .autor = true → nur für Admins / angemeldete Kunden / angemeldete Autoren */
  add(method, pattern, handler, options = {}) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handler, admin: !!options.admin, kunde: !!options.kunde, autor: !!options.autor });
  }

  get(p, h, o) { this.add('GET', p, h, o); }
  post(p, h, o) { this.add('POST', p, h, o); }
  put(p, h, o) { this.add('PUT', p, h, o); }
  patch(p, h, o) { this.add('PATCH', p, h, o); }
  delete(p, h, o) { this.add('DELETE', p, h, o); }

  async handle(req, res, url) {
    const pathname = url.pathname;
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.re.exec(pathname);
      if (!m) continue;
      pathMatched = true;
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      if (r.method !== method) continue;
      const params = {};
      try {
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      } catch {
        return sendError(res, 400, 'Ungültige Adresse.');
      }
      const session = await sessionOf(req);
      if (r.admin && session.role !== 'admin') {
        return sendError(res, 401, 'Anmeldung als Admin erforderlich.');
      }
      if (r.kunde && session.role !== 'kunde') {
        return sendError(res, 401, 'Bitte melden Sie sich mit Ihrem Kundenkonto an.', undefined, { needs: 'kunde' });
      }
      if (r.autor && session.role !== 'autor') {
        return sendError(res, 401, 'Bitte melden Sie sich mit Ihrem Autorenkonto an.', undefined, { needs: 'autor' });
      }
      try {
        await r.handler({ req, res, params, query: Object.fromEntries(url.searchParams), url, session });
      } catch (err) {
        if (err instanceof HttpError) {
          if (!res.headersSent) sendError(res, err.status, err.message, err.fields, err.extra);
          return;
        }
        throw err; // unerwartet → server.js antwortet mit 500
      }
      return;
    }
    if (pathMatched) return sendError(res, 405, 'Methode für diese Adresse nicht erlaubt.');
    return sendError(res, 404, 'Diese API-Adresse gibt es nicht.');
  }
}
