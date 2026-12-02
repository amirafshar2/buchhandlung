import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { APP_DIR, startServer, order, TEST_DB } from './helpers.js';

test('belegter Port: deutsche Meldung und Exit-Code 2', async () => {
  const blocker = net.createServer();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  const { port } = blocker.address();
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bda-port-'));
  try {
    const child = spawn(process.execPath, [path.join(APP_DIR, 'server', 'server.js')], {
      env: { ...process.env, PORT: String(port), BDA_DATA_DIR: dataDir, BDA_DB: TEST_DB }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    const code = await new Promise((r) => child.on('exit', r));
    assert.equal(code, 2);
    assert.match(err, new RegExp(`Port ${port} ist bereits belegt`));
  } finally {
    blocker.close();
    await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('Daten bleiben nach Neustart erhalten, keine .tmp-Reste', { skip: TEST_DB !== 'json' && 'nur im JSON-Betrieb' }, async () => {
  const s = await startServer();
  try {
    const book = (await s.api('GET', '/api/books?inStock=1')).json.items[0];
    const r = await s.api('POST', '/api/orders', order([{ bookId: book.id, qty: 1 }]));
    assert.equal(r.status, 201);
    const files = await fs.readdir(s.dataDir);
    assert.ok(!files.some((f) => f.endsWith('.tmp')), files.join(','));
    const saved = JSON.parse(await fs.readFile(path.join(s.dataDir, 'books.json'), 'utf8'));
    assert.equal(saved.find((b) => b.id === book.id).stock, book.stock - 1);
    const orders = JSON.parse(await fs.readFile(path.join(s.dataDir, 'orders.json'), 'utf8'));
    assert.equal(orders.length, 1);
    assert.equal(orders[0].number, r.json.number);
  } finally {
    await s.stop();
  }
});

test('Fächer aus config erscheinen auch ohne Bücher (count 0); neue Fächer aus Büchern kommen dazu', async () => {
  const seedDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bda-seed-'));
  await fs.writeFile(path.join(seedDir, 'books.json'), '[]');
  await fs.writeFile(path.join(seedDir, 'orders.json'), '[]');
  const s = await startServer({ env: { BDA_SEED_DIR: seedDir } });
  try {
    const cats = (await s.api('GET', '/api/categories')).json;
    assert.equal(cats.length, 8);
    assert.ok(cats.every((c) => c.count === 0));
    const created = await s.api('POST', '/api/books', {
      title: 'Ars Magna', author: 'Raimundus Lullus', category: 'Alchemie', isbn: '978-3-16-148410-0', priceCents: 100, stock: 1,
    }, { admin: true });
    assert.equal(created.status, 201);
    const after = (await s.api('GET', '/api/categories')).json;
    assert.equal(after.length, 9);
    assert.deepEqual(after[0], { name: 'Alchemie', count: 1 });
  } finally {
    await s.stop();
    await fs.rm(seedDir, { recursive: true, force: true, maxRetries: 5 });
  }
});
