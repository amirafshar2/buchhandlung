// Repository auf Basis einer JSON-Datei (ein Array von Objekten mit "id").
// Schnittstelle (async): findAll(filter), findById(id), create(obj), update(id, patch), delete(id).
// Eine spätere Datenbank-Variante (z. B. SqlBookRepository) muss genau diese Methoden anbieten.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

// Eine Warteschlange pro Datei (prozessweit), damit sich Schreibvorgänge nie überholen –
// auch wenn zwei Repository-Instanzen auf dieselbe Datei zeigen.
const queues = new Map();

function enqueue(file, task) {
  const prev = queues.get(file) || Promise.resolve();
  const next = prev.then(task, task);
  // Fehler eines Auftrags dürfen die Kette nicht blockieren.
  queues.set(file, next.catch(() => {}));
  return next;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Windows: rename schlägt gelegentlich mit EPERM/EBUSY/EACCES fehl, wenn Virenscanner oder
// Indexdienst die Zieldatei kurz geöffnet halten – dann kurz warten und erneut versuchen.
async function renameWithRetry(from, to) {
  const retryable = new Set(['EPERM', 'EBUSY', 'EACCES']);
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      if (!retryable.has(err.code) || attempt >= 10) throw err;
      await sleep(20 * (attempt + 1));
    }
  }
}

export async function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
    await renameWithRetry(tmp, file);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
}

export class JsonFileRepository {
  /**
   * @param {string} file      Laufzeitdatei, z. B. data/books.json
   * @param {string} [seedFile] Startdaten, aus denen die Laufzeitdatei erzeugt wird, falls sie fehlt
   */
  constructor(file, seedFile) {
    this.file = path.resolve(file);
    this.seedFile = seedFile ? path.resolve(seedFile) : null;
    this.cache = null; // Daten im Speicher; die Datei ist die dauerhafte Kopie
  }

  async #load() {
    if (this.cache) return this.cache;
    let text;
    try {
      text = await fs.readFile(this.file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      text = this.seedFile ? await fs.readFile(this.seedFile, 'utf8').catch(() => '[]') : '[]';
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const seeded = JSON.parse(text.replace(/^﻿/, '') || '[]');
      await writeJsonAtomic(this.file, seeded);
    }
    const parsed = JSON.parse(text.replace(/^﻿/, '') || '[]');
    if (!Array.isArray(parsed)) throw new Error(`${this.file} enthält kein JSON-Array.`);
    this.cache = parsed;
    return this.cache;
  }

  /** Erzeugt die Laufzeitdatei aus dem Seed, falls sie fehlt. */
  init() {
    return enqueue(this.file, () => this.#load().then(() => undefined));
  }

  // Lesezugriffe laufen ebenfalls durch die Warteschlange und sehen so immer einen konsistenten Stand.
  // filter: Funktion (obj => bool) oder Objekt mit Feld/Wert-Paaren (Gleichheit).
  // DB-Variante: hier würde der Filter in eine WHERE-Klausel übersetzt.
  findAll(filter) {
    return enqueue(this.file, async () => {
      const all = await this.#load();
      let list = all;
      if (typeof filter === 'function') list = all.filter(filter);
      else if (filter && typeof filter === 'object') {
        const entries = Object.entries(filter);
        list = all.filter((o) => entries.every(([k, v]) => o[k] === v));
      }
      return structuredClone(list);
    });
  }

  findById(id) {
    return enqueue(this.file, async () => {
      const found = (await this.#load()).find((o) => o.id === id);
      return found ? structuredClone(found) : null;
    });
  }

  create(obj) {
    return enqueue(this.file, async () => {
      const all = await this.#load();
      if (!obj.id) throw new Error('create() braucht eine id.');
      if (all.some((o) => o.id === obj.id)) throw new Error(`id ${obj.id} existiert bereits.`);
      const next = [...all, structuredClone(obj)];
      await writeJsonAtomic(this.file, next);
      this.cache = next;
      return structuredClone(obj);
    });
  }

  /**
   * patch: Objekt (wird flach übernommen) oder Funktion (aktuellesObjekt => Patch).
   * Die Funktionsform läuft innerhalb der Warteschlange und erlaubt so atomare
   * Lese-Ändere-Schreib-Vorgänge (DB-Variante: UPDATE … SET stock = stock - ? WHERE …).
   */
  update(id, patch) {
    return enqueue(this.file, async () => {
      const all = await this.#load();
      const idx = all.findIndex((o) => o.id === id);
      if (idx === -1) return null;
      const delta = typeof patch === 'function' ? patch(structuredClone(all[idx])) : patch;
      const updated = { ...all[idx], ...structuredClone(delta || {}), id };
      const next = all.slice();
      next[idx] = updated;
      await writeJsonAtomic(this.file, next);
      this.cache = next;
      return structuredClone(updated);
    });
  }

  delete(id) {
    return enqueue(this.file, async () => {
      const all = await this.#load();
      const next = all.filter((o) => o.id !== id);
      if (next.length === all.length) return false;
      await writeJsonAtomic(this.file, next);
      this.cache = next;
      return true;
    });
  }
}
