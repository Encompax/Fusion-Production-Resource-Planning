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

module.exports = { createReservation, totalReserved };
