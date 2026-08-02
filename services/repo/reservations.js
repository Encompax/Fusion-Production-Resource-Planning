const { run, all } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createReservation(inventoryId, sku, quantity, productId, intentKey = null, scope = {}) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  await run(
    'INSERT INTO reservations (id, inventoryId, sku, quantity, productId, createdAt, intentKey, workspaceKey, organizationName, ownerUid) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [
      id,
      inventoryId || null,
      sku,
      quantity,
      productId || null,
      createdAt,
      intentKey || null,
      scope.workspaceKey || 'legacy-default',
      scope.organizationName || null,
      scope.ownerUid || null
    ]
  );
  return { id, inventoryId, sku, quantity, productId, createdAt, intentKey, ...scope };
}

async function totalReservedForSku(sku) {
  const rows = await all('SELECT SUM(quantity) as total FROM reservations WHERE sku = ?', [sku]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function totalReservedForInventory(inventoryId, workspaceKey = null) {
  const rows = workspaceKey
    ? await all('SELECT SUM(quantity) as total FROM reservations WHERE inventoryId = ? AND workspaceKey = ?', [inventoryId, workspaceKey])
    : await all('SELECT SUM(quantity) as total FROM reservations WHERE inventoryId = ?', [inventoryId]);
  const total = rows && rows[0] && rows[0].total ? rows[0].total : 0;
  return total;
}

async function listReservations(sku, workspaceKey = null) {
  if (sku && workspaceKey) return all('SELECT * FROM reservations WHERE sku = ? AND workspaceKey = ? ORDER BY createdAt ASC', [sku, workspaceKey]);
  if (sku) return all('SELECT * FROM reservations WHERE sku = ? ORDER BY createdAt ASC', [sku]);
  if (workspaceKey) return all('SELECT * FROM reservations WHERE workspaceKey = ? ORDER BY createdAt ASC', [workspaceKey]);
  return all('SELECT * FROM reservations ORDER BY createdAt ASC', []);
}

async function listReservationsForProduct(sku, productId, workspaceKey = null) {
  if (workspaceKey) {
    return all(
      'SELECT * FROM reservations WHERE sku = ? AND productId = ? AND workspaceKey = ? ORDER BY createdAt ASC',
      [sku, productId, workspaceKey]
    );
  }
  return all('SELECT * FROM reservations WHERE sku = ? AND productId = ? ORDER BY createdAt ASC', [sku, productId]);
}

async function releaseReservationsByIntentKey(intentKey) {
  if (!intentKey) return 0;
  const rows = await all('SELECT id FROM reservations WHERE intentKey = ?', [intentKey]);
  if (!rows.length) return 0;
  await run('DELETE FROM reservations WHERE intentKey = ?', [intentKey]);
  return rows.length;
}

async function releaseReservation(id, workspaceKey = null) {
  if (workspaceKey) return run('DELETE FROM reservations WHERE id = ? AND workspaceKey = ?', [id, workspaceKey]);
  return run('DELETE FROM reservations WHERE id = ?', [id]);
}

async function expireReservations(olderThanMs, workspaceKey = null) {
  const cutoff = new Date(Date.now() - (olderThanMs || 24 * 60 * 60 * 1000)).toISOString();
  const rows = workspaceKey
    ? await all('SELECT id FROM reservations WHERE createdAt < ? AND workspaceKey = ?', [cutoff, workspaceKey])
    : await all('SELECT id FROM reservations WHERE createdAt < ?', [cutoff]);
  for (const r of rows) await releaseReservation(r.id, workspaceKey);
  return rows.length;
}

async function consumeReserved(sku, productId, amount, inventoryId = null, workspaceKey = null) {
  const rows = workspaceKey
    ? await all(
        'SELECT id, quantity FROM reservations WHERE sku = ? AND productId = ? AND workspaceKey = ? AND (? IS NULL OR inventoryId = ?) ORDER BY createdAt ASC',
        [sku, productId, workspaceKey, inventoryId, inventoryId]
      )
    : await all(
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

module.exports = {
  createReservation,
  totalReservedForSku,
  totalReservedForInventory,
  listReservations,
  listReservationsForProduct,
  releaseReservation,
  releaseReservationsByIntentKey,
  expireReservations,
  consumeReserved
};
