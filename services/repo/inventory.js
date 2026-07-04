const { run, all, get } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function addInventory(item) {
  const id = item.id || uuidv4();
  await run('INSERT INTO inventory (id, sku, quantity, location, receivedAt, metadata) VALUES (?,?,?,?,?,?)', [
    id,
    item.sku,
    item.quantity,
    item.location || null,
    item.receivedAt || new Date().toISOString(),
    item.metadata ? JSON.stringify(item.metadata) : null
  ]);
  return { id, ...item };
}

async function totalAvailable(sku) {
  const rows = await all('SELECT SUM(quantity) as total FROM inventory WHERE sku = ?', [sku]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function listAll() {
  return all('SELECT * FROM inventory ORDER BY receivedAt DESC', []);
}

module.exports = { addInventory, totalAvailable, listAll };
