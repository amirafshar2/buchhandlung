// Cover-Uploads: Data-URL prüfen (Typ + echte Dateisignatur + Größe) und unter
// data/uploads/<zufall>.<ext> speichern. DB/Objektspeicher würde hier andocken (z. B. S3).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOAD_DIR, UPLOAD_LIMIT_BYTES } from '../config.js';
import { badRequest, HttpError } from './errors.js';

const TYPES = {
  'image/jpeg': { ext: 'jpg', check: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', check: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', check: (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
};

export async function saveDataUrl(filename, dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw badRequest('Keine gültige Bilddatei übermittelt.', { dataUrl: 'Erwartet wird eine Data-URL.' });
  }
  const m = /^data:([\w.+/-]+);base64,([A-Za-z0-9+/=\s]*)$/.exec(dataUrl);
  if (!m) throw badRequest('Die Bilddaten sind beschädigt.', { dataUrl: 'Nur base64-kodierte Data-URLs.' });
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  const type = TYPES[mime];
  if (!type) throw new HttpError(415, 'Nur JPEG-, PNG- oder WebP-Bilder sind erlaubt.', { dataUrl: `Typ ${mime} nicht erlaubt.` });

  const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
  if (buf.length === 0) throw badRequest('Die Bilddatei ist leer.');
  if (buf.length > UPLOAD_LIMIT_BYTES) throw new HttpError(413, 'Das Bild ist größer als 5 MB.');
  if (!type.check(buf)) throw new HttpError(415, 'Der Dateiinhalt passt nicht zum angegebenen Bildtyp.');

  // Originalname wird nur geprüft, nie als Pfad verwendet.
  if (filename !== undefined && typeof filename !== 'string') throw badRequest('Ungültiger Dateiname.');

  const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${type.ext}`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  // Neuer Zufallsname je Upload, daher kein atomares Umbenennen nötig ('wx' = nie überschreiben)
  await fs.writeFile(path.join(UPLOAD_DIR, name), buf, { flag: 'wx' });
  return { url: `/uploads/${name}` };
}
