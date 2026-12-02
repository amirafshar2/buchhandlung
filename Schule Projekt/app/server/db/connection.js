// Verbindung zur Datenbank. Normalbetrieb: MySQL über das Paket „mysql2“.
// Alle Repositories benutzen nur db.query(sql, params):
//   SELECT → Array von Zeilen, sonst → { affectedRows }.
// Für die automatischen Tests gibt es dieselbe Schnittstelle zusätzlich mit dem in Node
// eingebauten SQLite (node:sqlite) – so läuft dieselbe SQL-Schicht auch ohne MySQL-Server.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');

/** schema.sql in einzelne Anweisungen zerlegen (Kommentarzeilen entfernen). */
export async function schemaStatements() {
  const text = await fs.readFile(SCHEMA_FILE, 'utf8');
  return text
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Verständliche Fehlermeldung, wenn MySQL nicht erreichbar ist. */
export class DatabaseError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'DatabaseError';
    this.cause = cause;
  }
}

/**
 * MySQL: Datenbank anlegen (falls nötig), Verbindungs-Pool öffnen.
 * @param {{host:string, port:number, user:string, password:string, database:string}} cfg
 */
export async function connectMySql(cfg) {
  let mysql;
  try {
    mysql = (await import('mysql2/promise')).default;
  } catch {
    throw new DatabaseError('Das Paket „mysql2“ fehlt. Bitte im Ordner app einmal „npm install“ ausführen '
      + '(die Startdateien erledigen das automatisch).');
  }
  if (!/^[A-Za-z0-9_]+$/.test(cfg.database)) {
    throw new DatabaseError(`Ungültiger Datenbankname „${cfg.database}“ (erlaubt: Buchstaben, Ziffern, _).`);
  }
  const common = {
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    charset: 'utf8mb4_unicode_ci',
    timezone: 'Z',        // alle Zeiten in UTC
    dateStrings: true,    // DATETIME/DATE als Text zurückgeben, Umrechnung macht das Repository
    connectTimeout: 5000,
  };

  // 1) Datenbank anlegen, falls es sie noch nicht gibt
  try {
    const conn = await mysql.createConnection(common);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.end();
  } catch (err) {
    throw new DatabaseError(mysqlHelp(err, cfg), err);
  }

  // 2) Pool für den laufenden Betrieb
  const pool = mysql.createPool({ ...common, database: cfg.database, connectionLimit: 10 });
  return {
    dialect: 'mysql',
    label: `MySQL ${cfg.host}:${cfg.port}/${cfg.database}`,
    async query(sql, params = []) {
      const [result] = await pool.query(sql, params);
      return result;
    },
    close: () => pool.end(),
  };
}

function mysqlHelp(err, cfg) {
  const where = `${cfg.host}:${cfg.port}`;
  if (err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') {
    return `MySQL ist unter ${where} nicht erreichbar. Bitte den MySQL-Server starten `
      + '(Mac: „brew services start mysql“, Windows: Dienst „MySQL80“ starten) '
      + 'und die Zugangsdaten in app/data/config.json („datenbank“) prüfen.';
  }
  if (err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_NOT_SUPPORTED_AUTH_MODE') {
    return `MySQL hat die Anmeldung als „${cfg.user}“ abgelehnt. Bitte Benutzer und Passwort in `
      + 'app/data/config.json unter „datenbank“ eintragen.';
  }
  return `MySQL-Fehler (${err.code || 'unbekannt'}): ${err.message}`;
}

/**
 * SQLite (nur für Tests): gleiche Schnittstelle wie MySQL. Die MySQL-Besonderheiten im
 * Schema (ENGINE, KEY …) werden beim Anlegen weggelassen.
 */
export async function connectSqlite(file) {
  const { DatabaseSync } = await import('node:sqlite');
  await fs.mkdir(path.dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec('PRAGMA foreign_keys = ON');
  return {
    dialect: 'sqlite',
    label: `SQLite-Testdatenbank ${file}`,
    async query(sql, params = []) {
      const values = params.map((v) => (v === undefined ? null : v));
      try {
        const stmt = database.prepare(sql);
        if (/^\s*select/i.test(sql)) return stmt.all(...values);
        const info = stmt.run(...values);
        return { affectedRows: Number(info.changes) };
      } catch (err) {
        // Wie MySQL melden, damit die Repositories nur einen Fehlercode kennen müssen
        if (/UNIQUE constraint failed|PRIMARY KEY/i.test(err.message)) err.code = 'ER_DUP_ENTRY';
        throw err;
      }
    },
    close: async () => database.close(),
  };
}

/** MySQL-Schema in SQLite-taugliche Form bringen (nur Testbetrieb). */
export function toSqliteDdl(statement) {
  return statement
    .replace(/\)\s*ENGINE=[^;]*$/i, ')')
    .replace(/,\s*KEY `\w+` \([^)]*\)/g, '')
    .replace(/UNIQUE KEY `\w+` \(/g, 'UNIQUE (');
}

/** Tabellen anlegen (idempotent). */
export async function ensureSchema(db) {
  for (const statement of await schemaStatements()) {
    await db.query(db.dialect === 'sqlite' ? toSqliteDdl(statement) : statement);
  }
  // Datenbanken aus Version 2.0 kennen sessions.author_id noch nicht → Spalte nachrüsten
  try {
    await db.query('SELECT `author_id` FROM `sessions` LIMIT 1');
  } catch {
    await db.query('ALTER TABLE `sessions` ADD COLUMN `author_id` VARCHAR(20) NULL');
  }
}
