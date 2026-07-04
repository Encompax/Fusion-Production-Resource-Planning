const { run, all } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createReservation(inventoryId, sku, quantity, productId) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  await run('INSERT INTO reservations (id, inventoryId, sku, quantity, productId, createdAt) VALUES (?,?,?,?,?,?)', [id, inventoryId || null, sku, quantity, productId || null, createdAt]);
  return { id, inventoryId, sku, quantity, productId, createdAt };
}

async function totalReservedForSku(sku) {
  const rows = await all('SELECT SUM(quantity) as total FROM reservations WHERE sku = ?', [sku]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function totalReservedForInventory(inventoryId) {
  const rows = await all('SELECT SUM(quantity) as total FROM reservations WHERE inventoryId = ?', [inventoryId]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function listReservations(sku) {
  if (sku) return all('SELECT * FROM reservations WHERE sku = ? ORDER BY createdAt ASC', [sku]);
  return all('SELECT * FROM reservations ORDER BY createdAt ASC', []);
}

async function listReservationsForProduct(sku, productId) {
  return all('SELECT * FROM reservations WHERE sku = ? AND productId = ? ORDER BY createdAt ASC', [sku, productId]);
}

async function releaseReservation(id) {
  await run('DELETE FROM reservations WHERE id = ?', [id]);
}

async function expireReservations(olderThanMs) {
  const cutoff = new Date(Date.now() - (olderThanMs || 24 * 60 * 60 * 1000)).toISOString();
  const rows = await all('SELECT id FROM reservations WHERE createdAt < ?', [cutoff]);
  for (const r of rows) await releaseReservation(r.id);
  return rows.length;
}

async function consumeReserved(sku, productId, amount, inventoryId = null) {
  const rows = await all(
    'SELECT id, quantity FROM reservations WHERE sku = ? AND productId = ? AND (? IS NULL OR inventoryId = ?) ORDER BY createdAt ASC',
    [sku, productId, inventoryId, inventoryId]
  );
  let remaining = amount;
  for (const r of rows) {
    if (remaining <= 0) break;
    if (r.quantity > remaining) {
      const newQty = r.quantity - remaining;
      await run('UPDATE reservations SET quantity = ? WHERE id = ?', [newQty, r.id]);
      remaining = 0;
      break;
    } else {
      remaining -= r.quantity;
      await run('DELETE FROM reservations WHERE id = ?', [r.id]);
    }
  }
  return remaining;
}

module.exports = { createReservation, totalReservedForSku, totalReservedForInventory, listReservations, listReservationsForProduct, releaseReservation, expireReservations, consumeReserved };
