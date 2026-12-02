// Die EINZIGE Stelle, an der festgelegt wird, welche Speicherart der Shop benutzt.
//   "mysql"  – Normalbetrieb: MySQL-Datenbank (Zugangsdaten in data/config.json → "datenbank")
//   "json"   – ohne Datenbankserver: JSON-Dateien in data/ (z. B. für schnelle Tests)
//   "sqlite" – nur für automatische Tests: gleiche SQL-Schicht wie MySQL, aber mit node:sqlite
// Services und Routen bleiben gleich, denn alle Varianten bieten
// findAll/findById/create/update/delete (async) an.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, SEED_DIR, DB } from '../config.js';
import { JsonFileRepository } from './JsonFileRepository.js';
import { SqlRepository, OrderSqlRepository } from './SqlRepository.js';
import { connectMySql, connectSqlite, ensureSchema, DatabaseError } from '../db/connection.js';

// Werden in initRepositories() belegt (ES-Module geben die aktuelle Belegung weiter).
export let bookRepository;
export let orderRepository;
export let customerRepository;
export let sessionRepository;
export let passwordResetRepository;
export let reviewRepository;
export let wishlistRepository;
export let mailRepository;
export let authorRepository;
export let authorRequestRepository;

let db = null;
export let storageLabel = '';

const BOOK_FIELDS = ['id', 'title', 'author', 'category', 'isbn', 'priceCents', 'description', 'stock', 'cover', 'createdAt', 'updatedAt'];

function useJson() {
  const json = (name, seed) => new JsonFileRepository(path.join(DATA_DIR, `${name}.json`), seed ? path.join(SEED_DIR, `${name}.json`) : undefined);
  bookRepository = json('books', true);
  orderRepository = json('orders', true);
  customerRepository = json('customers');
  sessionRepository = json('sessions');
  passwordResetRepository = json('password_resets');
  reviewRepository = json('reviews');
  wishlistRepository = json('wishlist');
  mailRepository = json('mails');
  authorRepository = json('authors');
  authorRequestRepository = json('author_requests');
  storageLabel = `JSON-Dateien in ${DATA_DIR}`;
}

function useSql(conn) {
  db = conn;
  const at = ['createdAt', 'updatedAt'];
  bookRepository = new SqlRepository(db, 'books', BOOK_FIELDS, { dates: at });
  orderRepository = new OrderSqlRepository(db);
  customerRepository = new SqlRepository(db, 'customers',
    ['id', 'name', 'email', 'passwordHash', 'street', 'zip', 'city', 'createdAt', 'updatedAt'], { dates: at });
  sessionRepository = new SqlRepository(db, 'sessions',
    ['id', 'role', 'customerId', 'authorId', 'expiresAt', 'createdAt'], { dates: ['expiresAt', 'createdAt'] });
  passwordResetRepository = new SqlRepository(db, 'password_resets',
    ['id', 'customerId', 'expiresAt', 'usedAt', 'createdAt'], { dates: ['expiresAt', 'usedAt', 'createdAt'] });
  reviewRepository = new SqlRepository(db, 'reviews',
    ['id', 'bookId', 'customerId', 'authorName', 'stars', 'comment', 'createdAt', 'updatedAt'], { dates: at });
  wishlistRepository = new SqlRepository(db, 'wishlist', ['id', 'customerId', 'bookId', 'createdAt'], { dates: ['createdAt'] });
  mailRepository = new SqlRepository(db, 'mails', ['id', 'recipient', 'subject', 'body', 'createdAt'], { dates: ['createdAt'] });
  authorRepository = new SqlRepository(db, 'authors',
    ['id', 'name', 'email', 'passwordHash', 'city', 'website', 'bio', 'createdAt', 'updatedAt'], { dates: at });
  authorRequestRepository = new SqlRepository(db, 'author_requests',
    ['id', 'number', 'authorId', 'title', 'category', 'isbn', 'description', 'sample', 'message', 'priceCents', 'copies',
      'status', 'adminNote', 'bookId', 'createdAt', 'updatedAt', 'reviewedAt', 'decidedAt'], { dates: [...at, 'reviewedAt', 'decidedAt'] });
  storageLabel = db.label;
}

/** Startdaten (seed/books.json) einmalig in die Datenbank übernehmen. */
async function seedSql() {
  const done = await db.query('SELECT `wert` FROM `meta` WHERE `name` = ?', ['startdaten']);
  if (done.length) return;
  let books = [];
  try {
    books = JSON.parse((await fs.readFile(path.join(SEED_DIR, 'books.json'), 'utf8')).replace(/^﻿/, '') || '[]');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  for (const b of books) {
    if (!(await bookRepository.findById(b.id))) await bookRepository.create(b);
  }
  await db.query('INSERT INTO `meta` (`name`, `wert`) VALUES (?, ?)', ['startdaten', new Date().toISOString()]);
}

/** Beim Serverstart aufrufen: Verbindung öffnen, Tabellen bzw. Dateien anlegen, Startdaten einspielen. */
export async function initRepositories() {
  if (DB.typ === 'json') {
    useJson();
    await Promise.all([bookRepository.init(), orderRepository.init()]);
    return;
  }
  if (DB.typ === 'mysql') useSql(await connectMySql(DB));
  else if (DB.typ === 'sqlite') useSql(await connectSqlite(DB.sqliteFile));
  else throw new DatabaseError(`Unbekannte Speicherart „${DB.typ}“ in config.json (erlaubt: mysql, json).`);
  await ensureSchema(db);
  await seedSql();
}

export async function closeRepositories() {
  if (db) await db.close().catch(() => {});
  db = null;
}
