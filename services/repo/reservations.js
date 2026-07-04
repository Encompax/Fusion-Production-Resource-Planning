const { run, all } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createReservation(sku, quantity, productId) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  await run('INSERT INTO reservations (id, sku, quantity, productId, createdAt) VALUES (?,?,?,?,?)', [id, sku, quantity, productId || null, createdAt]);
  return { id, sku, quantity, productId, createdAt };
}

async function totalReserved(sku) {
  const rows = await all('SELECT SUM(quantity) as total FROM reservations WHERE sku = ?', [sku]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function listReservations(sku) {
  if (sku) return all('SELECT * FROM reservations WHERE sku = ? ORDER BY createdAt ASC', [sku]);
  return all('SELECT * FROM reservations ORDER BY createdAt ASC', []);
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

// reduce reservation quantity for (sku, productId) by amount; delete if <=0
async function consumeReserved(sku, productId, amount) {
  // iterate reservations oldest-first
  const rows = await all('SELECT id, quantity FROM reservations WHERE sku = ? AND productId = ? ORDER BY createdAt ASC', [sku, productId]);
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
  return remaining; // amount still unreduced (0 means fully consumed)
}

module.exports = { createReservation, totalReserved, listReservations, releaseReservation, expireReservations, consumeReserved };
