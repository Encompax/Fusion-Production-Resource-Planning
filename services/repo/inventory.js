const { run, all } = require('../db');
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

async function consumeInventory(sku, quantity, preferredInventoryIds = []) {
  let remaining = quantity;
  const rows = await all('SELECT id, quantity FROM inventory WHERE sku = ? ORDER BY receivedAt ASC', [sku]);
  const orderedRows = preferredInventoryIds.length
    ? rows.filter((row) => preferredInventoryIds.includes(row.id)).concat(rows.filter((row) => !preferredInventoryIds.includes(row.id)))
    : rows;

  for (const r of orderedRows) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, r.quantity);
    const newQty = r.quantity - take;
    if (newQty > 0) {
      await run('UPDATE inventory SET quantity = ? WHERE id = ?', [newQty, r.id]);
    } else {
      await run('DELETE FROM inventory WHERE id = ?', [r.id]);
    }
    remaining -= take;
  }
  return quantity - remaining;
}

module.exports = { addInventory, totalAvailable, listAll, consumeInventory };
