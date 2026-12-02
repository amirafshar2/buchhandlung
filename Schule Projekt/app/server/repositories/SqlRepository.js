// Repository für eine MySQL-Tabelle – gleiche Schnittstelle wie JsonFileRepository:
// findAll(filter), findById(id), create(obj), update(id, patch), delete(id).
// Feldnamen im Programm sind camelCase (priceCents), in der Tabelle snake_case (price_cents).

const snake = (name) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** ISO-Zeitpunkt „2026-01-05T09:00:00.000Z“ → MySQL-DATETIME „2026-01-05 09:00:00.000“ */
export function toDbDate(iso) {
  if (iso === null || iso === undefined || iso === '') return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().replace('T', ' ').replace('Z', '');
}

/** MySQL-DATETIME (als Text, UTC) → ISO-Zeitpunkt */
export function fromDbDate(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const s = String(value);
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?/.exec(s);
  if (!m) return s;
  const ms = (m[3] || '.000').slice(0, 4).padEnd(4, '0');
  return `${m[1]}T${m[2]}${ms}Z`;
}

export class SqlRepository {
  /**
   * @param {object} db      Verbindung aus db/connection.js
   * @param {string} table   Tabellenname
   * @param {string[]} fields Spalten als camelCase-Feldnamen (inkl. "id")
   * @param {{dates?: string[], days?: string[]}} [types] DATETIME- bzw. DATE-Felder
   */
  constructor(db, table, fields, { dates = [], days = [] } = {}) {
    this.db = db;
    this.table = table;
    this.fields = fields;
    this.dates = new Set(dates);
    this.days = new Set(days);
  }

  col(field) {
    if (!this.fields.includes(field)) throw new Error(`Unbekanntes Feld ${field} in ${this.table}.`);
    return `\`${snake(field)}\``;
  }

  toDbValue(field, value) {
    if (this.dates.has(field)) return toDbDate(value);
    if (this.days.has(field)) return value ? String(value).slice(0, 10) : null;
    return value === undefined ? null : value;
  }

  /** Objekt → Zeile (nur bekannte Felder) */
  toRow(obj) {
    const row = {};
    for (const f of this.fields) if (f in obj) row[f] = this.toDbValue(f, obj[f]);
    return row;
  }

  /** Zeile → Objekt */
  fromRow(row) {
    const obj = {};
    for (const f of this.fields) {
      const v = row[snake(f)];
      if (this.dates.has(f)) obj[f] = fromDbDate(v);
      else if (this.days.has(f)) obj[f] = v ? String(v).slice(0, 10) : null;
      else obj[f] = v;
    }
    return obj;
  }

  /** Wird von Unterklassen genutzt, um verbundene Tabellen nachzuladen (z. B. Bestellpositionen). */
  async hydrate(list) {
    return list;
  }

  /**
   * filter: Objekt mit Feld/Wert-Paaren → WHERE feld = ? AND …
   *         Funktion → alle Zeilen laden und im Programm filtern.
   */
  async findAll(filter) {
    let sql = `SELECT * FROM \`${this.table}\``;
    const params = [];
    if (filter && typeof filter === 'object') {
      const parts = Object.entries(filter).map(([k, v]) => {
        params.push(this.toDbValue(k, v));
        return `${this.col(k)} = ?`;
      });
      if (parts.length) sql += ` WHERE ${parts.join(' AND ')}`;
    }
    const rows = await this.db.query(sql, params);
    let list = await this.hydrate(rows.map((r) => this.fromRow(r)));
    if (typeof filter === 'function') list = list.filter(filter);
    return list;
  }

  async findById(id) {
    const rows = await this.db.query(`SELECT * FROM \`${this.table}\` WHERE \`id\` = ?`, [id]);
    if (!rows.length) return null;
    const [obj] = await this.hydrate([this.fromRow(rows[0])]);
    return obj;
  }

  async insertRow(obj) {
    const row = this.toRow(obj);
    const keys = Object.keys(row);
    await this.db.query(
      `INSERT INTO \`${this.table}\` (${keys.map((k) => this.col(k)).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
      keys.map((k) => row[k]),
    );
  }

  async create(obj) {
    if (!obj.id) throw new Error('create() braucht eine id.');
    await this.insertRow(obj);
    return structuredClone(obj);
  }

  /** patch: Objekt oder Funktion (aktuellesObjekt => Patch), wie beim JSON-Repository. */
  async update(id, patch) {
    let delta = patch;
    if (typeof patch === 'function') {
      const current = await this.findById(id);
      if (!current) return null;
      delta = patch(current);
    }
    const row = this.toRow(delta || {});
    delete row.id;
    const keys = Object.keys(row);
    if (keys.length) {
      await this.db.query(
        `UPDATE \`${this.table}\` SET ${keys.map((k) => `${this.col(k)} = ?`).join(', ')} WHERE \`id\` = ?`,
        [...keys.map((k) => row[k]), id],
      );
    }
    return this.findById(id);
  }

  async delete(id) {
    const res = await this.db.query(`DELETE FROM \`${this.table}\` WHERE \`id\` = ?`, [id]);
    return res.affectedRows > 0;
  }

  init() {
    return Promise.resolve();
  }
}

/**
 * Bestellungen: Kopfdaten in `orders`, Positionen in `order_items`.
 * Nach außen sieht eine Bestellung genauso aus wie im JSON-Betrieb
 * ({ …, customer: {name, email, …}, items: [...] }).
 */
const CUSTOMER_KEYS = ['name', 'email', 'street', 'zip', 'city'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export class OrderSqlRepository extends SqlRepository {
  constructor(db) {
    super(db, 'orders', [
      'id', 'number', 'customerId', 'status',
      ...CUSTOMER_KEYS.map((k) => `customer${cap(k)}`),
      'shipping', 'payment', 'subtotalCents', 'shippingCents', 'totalCents', 'estimatedDelivery',
      'createdAt', 'updatedAt', 'processingAt', 'shippedAt', 'deliveredAt', 'cancelledAt',
    ], {
      dates: ['createdAt', 'updatedAt', 'processingAt', 'shippedAt', 'deliveredAt', 'cancelledAt'],
      days: ['estimatedDelivery'],
    });
  }

  toRow(obj) {
    const flat = { ...obj };
    if (obj.customer) for (const k of CUSTOMER_KEYS) flat[`customer${cap(k)}`] = obj.customer[k] ?? '';
    return super.toRow(flat);
  }

  fromRow(row) {
    const flat = super.fromRow(row);
    const obj = { ...flat, customer: {} };
    for (const k of CUSTOMER_KEYS) {
      obj.customer[k] = flat[`customer${cap(k)}`];
      delete obj[`customer${cap(k)}`];
    }
    return obj;
  }

  async hydrate(orders) {
    if (!orders.length) return orders;
    const ids = orders.map((o) => o.id);
    const rows = await this.db.query(
      `SELECT * FROM \`order_items\` WHERE \`order_id\` IN (${ids.map(() => '?').join(', ')}) ORDER BY \`order_id\`, \`pos\``,
      ids,
    );
    const byOrder = new Map(ids.map((id) => [id, []]));
    for (const r of rows) {
      byOrder.get(r.order_id)?.push({
        bookId: r.book_id, title: r.title, author: r.author, priceCents: Number(r.price_cents), qty: Number(r.qty),
      });
    }
    return orders.map((o) => ({ ...o, items: byOrder.get(o.id) || [] }));
  }

  async create(order) {
    await this.insertRow(order);
    try {
      let pos = 0;
      for (const it of order.items || []) {
        await this.db.query(
          'INSERT INTO `order_items` (`order_id`, `pos`, `book_id`, `title`, `author`, `price_cents`, `qty`) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [order.id, ++pos, it.bookId, it.title, it.author, it.priceCents, it.qty],
        );
      }
    } catch (err) {
      await this.db.query('DELETE FROM `orders` WHERE `id` = ?', [order.id]).catch(() => {});
      throw err;
    }
    return structuredClone(order);
  }
}
