// Fachlicher Fehler mit HTTP-Status; die Routen-Schicht wandelt ihn in
// { error, fields? } um.
export class HttpError extends Error {
  constructor(status, message, fields, extra) {
    super(message);
    this.status = status;
    if (fields && Object.keys(fields).length) this.fields = fields;
    if (extra) this.extra = extra;
  }
}

export const badRequest = (msg, fields) => new HttpError(400, msg, fields);
export const notFound = (msg = 'Nicht gefunden.') => new HttpError(404, msg);
export const conflict = (msg, extra) => new HttpError(409, msg, undefined, extra);
export const unauthorized = (msg = 'Anmeldung als Admin erforderlich.') => new HttpError(401, msg);
