// /api/books – Routen sprechen nur mit den Services.
import { sendJson, sendNoContent, readJsonBody } from '../http/helpers.js';
import * as books from '../services/bookService.js';
import * as reviews from '../services/reviewService.js';
import { authorOfBook } from '../services/authorService.js';

export function register(router) {
  router.get('/api/books', async ({ res, query }) => sendJson(res, 200, await books.listBooks(query)));
  // Buchdetails – mit der Vorstellung des Autors, falls das Buch über eine Autorenanfrage kam
  router.get('/api/books/:id', async ({ res, params }) => {
    const book = await books.getBook(params.id);
    sendJson(res, 200, { ...book, authorProfile: await authorOfBook(book.id) });
  });
  router.post('/api/books', async ({ req, res }) => sendJson(res, 201, await books.createBook(await readJsonBody(req))), { admin: true });
  router.put('/api/books/:id', async ({ req, res, params }) => sendJson(res, 200, await books.updateBook(params.id, await readJsonBody(req))), { admin: true });
  router.delete('/api/books/:id', async ({ res, params }) => { await books.deleteBook(params.id); sendNoContent(res); }, { admin: true });

  // Bewertungen (Story 18, 19): lesen darf jeder, schreiben nur angemeldete Kunden
  router.get('/api/books/:id/bewertungen', async ({ res, params, session }) => {
    sendJson(res, 200, await reviews.listReviews(params.id, session.customerId));
  });
  router.post('/api/books/:id/bewertungen', async ({ req, res, params, session }) => {
    sendJson(res, 201, await reviews.saveReview(params.id, session.customerId, await readJsonBody(req)));
  }, { kunde: true });
}
