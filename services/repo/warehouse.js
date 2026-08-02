const { v4: uuidv4 } = require('uuid');
const { all, get, run } = require('../db');
const Inventory = require('./inventory');

const LOCATION_TYPES = new Set(['receiving', 'reserve', 'pick', 'staging', 'pallet_prep', 'qc', 'finished_goods']);

function requireWorkspace(scope = {}) {
  const workspaceKey = String(scope.workspaceKey || '').trim();
  if (!workspaceKey) throw new Error('workspaceKey required');
  return workspaceKey;
}

function normalizeCode(value, label) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!normalized) throw new Error(`${label} required`);
  return normalized;
}

function createTrkCode() {
  return `TRK-${uuidv4().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
}

async function createLocation(input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const code = normalizeCode(input.code, 'location code');
  const locationType = String(input.locationType || 'reserve').trim().toLowerCase();
  if (!LOCATION_TYPES.has(locationType)) throw new Error('invalid location type');
  const now = new Date().toISOString();
  const location = {
    id: input.id || uuidv4(), workspaceKey, code, locationType,
    status: String(input.status || 'active').trim().toLowerCase(),
    capacity: input.capacity == null || input.capacity === '' ? null : Number(input.capacity),
    createdAt: now, updatedAt: now
  };
  if (location.capacity != null && (!Number.isFinite(location.capacity) || location.capacity < 0)) throw new Error('invalid location capacity');
  await run(
    'INSERT INTO inventory_locations (id, workspaceKey, code, locationType, status, capacity, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)',
    [location.id, workspaceKey, code, locationType, location.status, location.capacity, now, now]
  );
  return location;
}

async function listLocations(workspaceKey) {
  requireWorkspace({ workspaceKey });
  return all('SELECT * FROM inventory_locations WHERE workspaceKey = ? ORDER BY code ASC', [workspaceKey]);
}

async function createTemporaryReceivingKey(input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const quantity = Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity must be a positive whole number');
  const now = new Date().toISOString();
  const record = {
    id: uuidv4(), keyCode: createTrkCode(), workspaceKey,
    organizationName: scope.organizationName || null, ownerUid: scope.ownerUid || null,
    upc: normalizeCode(input.upc, 'UPC'), sku: normalizeCode(input.sku || input.upc, 'SKU'),
    quantity, palletReference: String(input.palletReference || '').trim() || null,
    receivingLocation: normalizeCode(input.receivingLocation || 'RECEIVING', 'receiving location'),
    destinationLocation: null, status: 'open', createdAt: now, putAwayAt: null
  };
  await run(
    `INSERT INTO temporary_receiving_keys
      (id, keyCode, workspaceKey, organizationName, ownerUid, upc, sku, quantity, palletReference, receivingLocation, destinationLocation, status, createdAt, putAwayAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [record.id, record.keyCode, workspaceKey, record.organizationName, record.ownerUid, record.upc, record.sku, record.quantity,
      record.palletReference, record.receivingLocation, null, record.status, now, null]
  );
  await recordMovement({ workspaceKey, movementType: 'receive_trk', trkId: record.id, sku: record.sku, upc: record.upc,
    quantity, toLocation: record.receivingLocation, actorUid: scope.ownerUid });
  return record;
}

async function listTemporaryReceivingKeys(workspaceKey, status = null) {
  requireWorkspace({ workspaceKey });
  return status
    ? all('SELECT * FROM temporary_receiving_keys WHERE workspaceKey = ? AND status = ? ORDER BY createdAt DESC', [workspaceKey, status])
    : all('SELECT * FROM temporary_receiving_keys WHERE workspaceKey = ? ORDER BY createdAt DESC', [workspaceKey]);
}

async function findTemporaryReceivingKey(keyCode, workspaceKey) {
  requireWorkspace({ workspaceKey });
  return get('SELECT * FROM temporary_receiving_keys WHERE keyCode = ? AND workspaceKey = ?', [normalizeCode(keyCode, 'TRK'), workspaceKey]);
}

async function putAwayTemporaryReceivingKey(keyCode, input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const trk = await findTemporaryReceivingKey(keyCode, workspaceKey);
  if (!trk) throw new Error('TRK not found');
  if (trk.status !== 'open') throw new Error('TRK has already been put away');
  const destinationLocation = normalizeCode(input.destinationLocation, 'destination location');
  const location = await get('SELECT * FROM inventory_locations WHERE workspaceKey = ? AND code = ? AND status = ?', [workspaceKey, destinationLocation, 'active']);
  if (!location) throw new Error('active destination location not found');

  const inventory = await Inventory.addInventory({
    workspaceKey, organizationName: scope.organizationName || trk.organizationName, ownerUid: scope.ownerUid || trk.ownerUid,
    sku: trk.sku, quantity: trk.quantity, location: destinationLocation,
    metadata: { upc: trk.upc, trkId: trk.id, trkCode: trk.keyCode, palletReference: trk.palletReference }
  });
  const putAwayAt = new Date().toISOString();
  await run('UPDATE temporary_receiving_keys SET status = ?, destinationLocation = ?, putAwayAt = ? WHERE id = ? AND workspaceKey = ?',
    ['put_away', destinationLocation, putAwayAt, trk.id, workspaceKey]);
  await recordMovement({ workspaceKey, movementType: 'trk_putaway', inventoryId: inventory.id, trkId: trk.id, sku: trk.sku,
    upc: trk.upc, quantity: trk.quantity, fromLocation: trk.receivingLocation, toLocation: destinationLocation,
    actorUid: scope.ownerUid, reason: input.reason || 'TRK put-away' });
  return { ...trk, status: 'put_away', destinationLocation, putAwayAt, inventoryId: inventory.id };
}

async function recordMovement(input) {
  const movement = {
    id: uuidv4(), workspaceKey: requireWorkspace(input), movementType: input.movementType,
    inventoryId: input.inventoryId || null, trkId: input.trkId || null, sku: input.sku,
    upc: input.upc || null, quantity: Number(input.quantity), fromLocation: input.fromLocation || null,
    toLocation: input.toLocation || null, actorUid: input.actorUid || null, reason: input.reason || null,
    createdAt: new Date().toISOString()
  };
  await run(`INSERT INTO inventory_movements
    (id, workspaceKey, movementType, inventoryId, trkId, sku, upc, quantity, fromLocation, toLocation, actorUid, reason, createdAt)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, Object.values(movement));
  return movement;
}

async function listMovements(workspaceKey) {
  requireWorkspace({ workspaceKey });
  return all('SELECT * FROM inventory_movements WHERE workspaceKey = ? ORDER BY createdAt DESC', [workspaceKey]);
}

async function adjustInventory(input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const inventoryId = String(input.inventoryId || '').trim();
  const reason = String(input.reason || '').trim();
  const quantityDelta = Number(input.quantityDelta);
  if (!inventoryId) throw new Error('inventoryId required');
  if (!reason) throw new Error('adjustment reason required');
  if (!Number.isInteger(quantityDelta) || quantityDelta === 0) throw new Error('quantity adjustment must be a non-zero whole number');
  const inventory = await get('SELECT * FROM inventory WHERE id = ? AND workspaceKey = ?', [inventoryId, workspaceKey]);
  if (!inventory) throw new Error('inventory record not found');
  const newQuantity = Number(inventory.quantity) + quantityDelta;
  if (newQuantity < 0) throw new Error('adjustment cannot make inventory negative');

  const destinationLocation = input.destinationLocation
    ? normalizeCode(input.destinationLocation, 'destination location')
    : inventory.location;
  if (destinationLocation !== inventory.location) {
    const location = await get('SELECT * FROM inventory_locations WHERE workspaceKey = ? AND code = ? AND status = ?', [workspaceKey, destinationLocation, 'active']);
    if (!location) throw new Error('active destination location not found');
  }
  await run('UPDATE inventory SET quantity = ?, location = ? WHERE id = ? AND workspaceKey = ?', [newQuantity, destinationLocation, inventoryId, workspaceKey]);
  const movement = await recordMovement({
    workspaceKey, movementType: 'inventory_adjustment', inventoryId, sku: inventory.sku,
    quantity: quantityDelta, fromLocation: inventory.location, toLocation: destinationLocation,
    actorUid: scope.ownerUid, reason
  });
  return { ...inventory, quantity: newQuantity, location: destinationLocation, movement };
}

module.exports = {
  LOCATION_TYPES,
  createLocation,
  adjustInventory,
  createTemporaryReceivingKey,
  findTemporaryReceivingKey,
  listLocations,
  listMovements,
  listTemporaryReceivingKeys,
  putAwayTemporaryReceivingKey
};
