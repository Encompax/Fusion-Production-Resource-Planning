const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const dataDir = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const DB_PATH = path.join(dataDir, 'fusion_prp.sqlite3');

const db = new sqlite3.Database(DB_PATH);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

async function init() {
  await run(`CREATE TABLE IF NOT EXISTS inventory (
    id TEXT PRIMARY KEY,
    sku TEXT,
    quantity INTEGER,
    location TEXT,
    receivedAt TEXT,
    metadata TEXT
  )`);

  await run(`CREATE TABLE IF NOT EXISTS bom (
    productId TEXT PRIMARY KEY
  )`);

  await run(`CREATE TABLE IF NOT EXISTS bom_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productId TEXT,
    sku TEXT,
    quantity INTEGER
  )`);

  await run(`CREATE TABLE IF NOT EXISTS reservations (
    id TEXT PRIMARY KEY,
    sku TEXT,
    quantity INTEGER,
    productId TEXT,
    createdAt TEXT
  )`);

  // ensure reservations has inventoryId column for tying reservations to receipts
  const cols = await all("PRAGMA table_info('reservations')");
  const hasInventoryId = cols && cols.find(c => c && c.name === 'inventoryId');
  if (!hasInventoryId) {
    await run('ALTER TABLE reservations ADD COLUMN inventoryId TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS work_orders (
    id TEXT PRIMARY KEY,
    productId TEXT,
    quantity INTEGER,
    dueDate TEXT,
    status TEXT
  )`);
}

module.exports = { db, run, all, get, init };
