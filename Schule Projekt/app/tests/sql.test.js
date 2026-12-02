// SQL-Schicht (wie im MySQL-Betrieb): Umrechnung der Zeitpunkte, Schema, Daten nach Neustart.
// Läuft mit dem eingebauten SQLite, damit kein MySQL-Server nötig ist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startServer, order } from './helpers.js';
import { toDbDate, fromDbDate } from '../server/repositories/SqlRepository.js';
import { schemaStatements, toSqliteDdl } from '../server/db/connection.js';

test('Zeitpunkte: ISO ↔ MySQL-DATETIME(3)', () => {
  assert.equal(toDbDate('2026-01-05T09:00:00.000Z'), '2026-01-05 09:00:00.000');
  assert.equal(toDbDate(null), null);
  assert.equal(toDbDate('Quatsch'), null);
  assert.equal(fromDbDate('2026-01-05 09:00:00.000'), '2026-01-05T09:00:00.000Z');
  assert.equal(fromDbDate('2026-01-05 09:00:00'), '2026-01-05T09:00:00.000Z');
  assert.equal(fromDbDate('2026-01-05 09:00:00.5'), '2026-01-05T09:00:00.500Z');
  assert.equal(fromDbDate(new Date('2026-01-05T09:00:00Z')), '2026-01-05T09:00:00.000Z');
  assert.equal(fromDbDate(null), null);
});

test('schema.sql: alle Tabellen, MySQL-Syntax, für SQLite umsetzbar', async () => {
  const statements = await schemaStatements();
  const tables = statements.map((st) => /CREATE TABLE IF NOT EXISTS `(\w+)`/.exec(st)?.[1]);
  assert.deepEqual(tables, ['books', 'customers', 'orders', 'order_items', 'reviews', 'wishlist', 'authors', 'author_requests', 'sessions', 'password_resets', 'mails', 'meta']);
  for (const st of statements) {
    assert.match(st, /ENGINE=InnoDB DEFAULT CHARSET=utf8mb4/);
    const lite = toSqliteDdl(st);
    assert.ok(!/ENGINE|UNIQUE KEY|\bKEY `/.test(lite), lite);
  }
});

test('Datenbank: Daten bleiben nach Neustart erhalten, Startdaten nur einmal', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bda-sql-'));
  const env = { BDA_DB: 'sqlite', BDA_SQLITE_FILE: path.join(dir, 'shop.sqlite') };
  try {
    let s = await startServer({ env });
    const book = (await s.api('GET', '/api/books?inStock=1')).json.items[0];
    const r = await s.api('POST', '/api/orders', order([{ bookId: book.id, qty: 1 }]));
    assert.equal(r.status, 201);
    const token = await s.kunde();
    // Ein Buch löschen: nach dem Neustart darf es nicht wieder aus den Startdaten auftauchen
    const victim = (await s.api('GET', '/api/books?sort=title')).json.items.at(-1);
    assert.equal((await s.api('DELETE', `/api/books/${victim.id}`, undefined, { admin: true })).status, 204);
    await s.stop();

    s = await startServer({ env });
    try {
      assert.match((await s.api('GET', '/api/info')).json.speicher, /SQLite/);
      const books = (await s.api('GET', '/api/books?pageSize=100')).json;
      assert.equal(books.total, 23);
      assert.equal(books.items.find((b) => b.id === book.id).stock, book.stock - 1);
      // Sitzung überlebt den Neustart (steht in der Tabelle sessions)
      const mine = await s.api('GET', '/api/kunden/ich/bestellungen', undefined, { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(mine.status, 200);
      assert.equal(mine.json[0].number, r.json.number);
      assert.deepEqual(mine.json[0].items, r.json.items);
      assert.equal(mine.json[0].createdAt, r.json.createdAt);
    } finally {
      await s.stop();
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('MySQL nicht erreichbar: verständliche Meldung statt Absturz', async () => {
  const { spawn } = await import('node:child_process');
  const { APP_DIR } = await import('./helpers.js');
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bda-nomysql-'));
  try {
    const child = spawn(process.execPath, [path.join(APP_DIR, 'server', 'server.js')], {
      env: { ...process.env, PORT: '0', BDA_DATA_DIR: dataDir, BDA_DB: 'mysql', BDA_MYSQL_HOST: '127.0.0.1', BDA_MYSQL_PORT: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    const code = await new Promise((r) => child.on('exit', r));
    assert.equal(code, 3);
    assert.match(err, /MySQL ist unter 127\.0\.0\.1:1 nicht erreichbar/);
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
  }
});
