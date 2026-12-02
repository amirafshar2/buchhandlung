// Anmeldungen (Sitzungen) für Kunden und Admin.
// Das Token bekommt nur der Browser; in der Datenbank steht sein SHA-256-Hash
// (Tabelle sessions). Sitzungen überstehen so auch einen Neustart des Servers.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { ADMIN_PASSWORD, ADMIN_OHNE_PASSWORT, TOKEN_TTL_MS } from '../config.js';
import { sessionRepository } from '../repositories/index.js';

const scrypt = promisify(crypto.scrypt);

export const sha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');

// Beide Seiten vorher hashen, damit timingSafeEqual gleich lange Puffer bekommt
// und die Passwortlänge nicht über die Laufzeit verraten wird.
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a), 'utf8').digest();
  const hb = crypto.createHash('sha256').update(String(b), 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

// ---------------------------------------------------------------------------
// Passwörter der Kunden: scrypt mit zufälligem Salz → "scrypt$<salz>$<hash>"
// ---------------------------------------------------------------------------
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(String(password), salt, 64);
  return `scrypt$${salt}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [kind, salt, hex] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hex) return false;
  const hash = await scrypt(String(password), salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
}

// ---------------------------------------------------------------------------
// Sitzungen
// ---------------------------------------------------------------------------
async function purgeExpired() {
  const now = Date.now();
  const old = await sessionRepository.findAll((s) => new Date(s.expiresAt).getTime() <= now);
  for (const s of old) await sessionRepository.delete(s.id);
}

/** Neue Sitzung anlegen; liefert das Token (nur dieses eine Mal im Klartext). */
export async function createSession(role, customerId = null, authorId = null) {
  await purgeExpired();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  await sessionRepository.create({
    id: sha256(token),
    role,
    customerId,
    authorId,
    expiresAt: new Date(now + TOKEN_TTL_MS).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  return token;
}

/** Liest „Authorization: Bearer <token>“ aus den Headern. */
export function tokenFromRequest(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+([A-Za-z0-9]{1,200})$/.exec(h.trim());
  return m ? m[1] : null;
}

const GUEST = Object.freeze({ role: 'gast', customerId: null, authorId: null });
const ROLES = ['admin', 'kunde', 'autor'];

/** Sitzung zur Anfrage: { role: 'gast' | 'kunde' | 'autor' | 'admin', customerId, authorId } */
export async function sessionOf(req) {
  const token = tokenFromRequest(req);
  if (!token) return GUEST;
  const s = await sessionRepository.findById(sha256(token));
  if (!s) return GUEST;
  if (new Date(s.expiresAt).getTime() <= Date.now()) {
    await sessionRepository.delete(s.id);
    return GUEST;
  }
  const role = ROLES.includes(s.role) ? s.role : 'gast';
  return { role, customerId: s.customerId || null, authorId: s.authorId || null, token };
}

export async function logout(token) {
  if (token) await sessionRepository.delete(sha256(token));
}

/** Alle Sitzungen eines Kunden beenden (z. B. nach neuem Passwort). */
export async function logoutCustomerEverywhere(customerId) {
  for (const s of await sessionRepository.findAll({ customerId })) await sessionRepository.delete(s.id);
}

/** Alle Sitzungen eines Autors beenden (z. B. nach neuem Passwort). */
export async function logoutAuthorEverywhere(authorId) {
  for (const s of await sessionRepository.findAll({ authorId })) await sessionRepository.delete(s.id);
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
/** Admin-Token oder null bei falschem Passwort. */
export async function adminLogin(password) {
  if (typeof password !== 'string' || !safeEqual(password, ADMIN_PASSWORD)) return null;
  return createSession('admin');
}

/** Ist der Wechsel zum Admin ohne Passwort erlaubt? */
export function switchAllowed() {
  return ADMIN_OHNE_PASSWORT;
}

/** Admin-Token ohne Passwort – nur wenn in config.json erlaubt, sonst null. */
export async function switchToAdmin() {
  return ADMIN_OHNE_PASSWORT ? createSession('admin') : null;
}
