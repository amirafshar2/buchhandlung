// Zentrale Konfiguration: Port, Pfade, Admin-Passwort, Datenbank.
// Alle Pfade werden über node:path gebildet (macOS und Windows).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
export const APP_DIR = path.resolve(serverDir, '..');

// Für Tests lassen sich Datenordner, Seed-Ordner und public-Ordner per Umgebungsvariable umbiegen.
export const DATA_DIR = path.resolve(process.env.BDA_DATA_DIR || path.join(APP_DIR, 'data'));
export const SEED_DIR = path.resolve(process.env.BDA_SEED_DIR || path.join(APP_DIR, 'data', 'seed'));
export const PUBLIC_DIR = path.resolve(process.env.BDA_PUBLIC_DIR || path.join(APP_DIR, 'public'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const LOG_FILE = path.join(DATA_DIR, 'server.log');

const rawPort = process.env.PORT;
export const PORT = rawPort !== undefined && rawPort !== '' && Number.isInteger(Number(rawPort)) ? Number(rawPort) : 3456;
export const HOST = process.env.HOST || '127.0.0.1';

// Versionsnummer zentral aus package.json (eine Quelle für Mac und Windows)
export const VERSION = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version || '0.0.0'; }
  catch { return '0.0.0'; }
})();

export const BODY_LIMIT_BYTES = 8 * 1024 * 1024;
export const UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024;
export const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

const DEFAULT_CATEGORIES = ['Geschichte', 'Kunst & Design', 'Literatur', 'Mathematik',
  'Naturwissenschaften', 'Philosophie', 'Sprachen', 'Wirtschaft'];

// config.json liegt im Datenordner; fehlt sie dort (z. B. Test-Tempordner), gilt app/data/config.json.
function loadConfigFile() {
  const candidates = [path.join(DATA_DIR, 'config.json'), path.join(APP_DIR, 'data', 'config.json')];
  for (const file of candidates) {
    try {
      const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
      return JSON.parse(text);
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn(`Warnung: ${file} konnte nicht gelesen werden (${err.message}).`);
    }
  }
  return {};
}

const fileConfig = loadConfigFile();
export const ADMIN_PASSWORD = String(process.env.BDA_ADMIN_PASSWORD || fileConfig.adminPassword || 'admin');
// Rollenwechsel Gast → Admin ohne Passwort (Demo-Komfort). In config.json mit
// "adminOhnePasswort": false abschalten; dann gilt nur noch der Passwort-Login.
const envSwitch = process.env.BDA_ADMIN_OHNE_PASSWORT;
export const ADMIN_OHNE_PASSWORT = envSwitch !== undefined && envSwitch !== ''
  ? !['0', 'false', 'nein'].includes(envSwitch.toLowerCase())
  : fileConfig.adminOhnePasswort !== false;
// Datenbank: Standard ist MySQL. In config.json unter "datenbank" einstellbar,
// für Tests per Umgebungsvariable BDA_DB=json|sqlite umschaltbar.
const dbFile = fileConfig.datenbank && typeof fileConfig.datenbank === 'object' ? fileConfig.datenbank : {};
const env = (name) => (process.env[name] !== undefined && process.env[name] !== '' ? process.env[name] : undefined);
export const DB = {
  typ: String(env('BDA_DB') ?? dbFile.typ ?? 'mysql').toLowerCase(),
  host: String(env('BDA_MYSQL_HOST') ?? dbFile.host ?? '127.0.0.1'),
  port: Number(env('BDA_MYSQL_PORT') ?? dbFile.port ?? 3306),
  user: String(env('BDA_MYSQL_USER') ?? dbFile.user ?? 'root'),
  password: String(env('BDA_MYSQL_PASSWORD') ?? dbFile.password ?? ''),
  database: String(env('BDA_MYSQL_DATABASE') ?? dbFile.database ?? 'buecher_shop'),
  sqliteFile: path.resolve(env('BDA_SQLITE_FILE') ?? path.join(DATA_DIR, 'test.sqlite')),
};

// Kundensitzungen und Links zum Zurücksetzen des Passworts
export const RESET_TTL_MS = 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 8;

export const CATEGORIES = Array.isArray(fileConfig.categories) && fileConfig.categories.length
  ? fileConfig.categories.map(String)
  : DEFAULT_CATEGORIES;
