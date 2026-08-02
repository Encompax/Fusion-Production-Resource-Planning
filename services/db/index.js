const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const dataDir = process.env.FUSION_SQLITE_DB_DIR || path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const DB_PATH = process.env.FUSION_SQLITE_DB_PATH || path.join(dataDir, 'fusion_prp.sqlite3');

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

  const inventoryCols = await all("PRAGMA table_info('inventory')");
  const hasInventoryWorkspaceKey = inventoryCols && inventoryCols.find(c => c && c.name === 'workspaceKey');
  if (!hasInventoryWorkspaceKey) {
    await run('ALTER TABLE inventory ADD COLUMN workspaceKey TEXT');
    await run("UPDATE inventory SET workspaceKey = 'legacy-default' WHERE workspaceKey IS NULL");
  }
  const hasInventoryOrganizationName = inventoryCols && inventoryCols.find(c => c && c.name === 'organizationName');
  if (!hasInventoryOrganizationName) {
    await run('ALTER TABLE inventory ADD COLUMN organizationName TEXT');
  }
  const hasInventoryOwnerUid = inventoryCols && inventoryCols.find(c => c && c.name === 'ownerUid');
  if (!hasInventoryOwnerUid) {
    await run('ALTER TABLE inventory ADD COLUMN ownerUid TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS bom (
    productId TEXT PRIMARY KEY
  )`);

  const bomCols = await all("PRAGMA table_info('bom')");
  const hasBomWorkspaceKey = bomCols && bomCols.find(c => c && c.name === 'workspaceKey');
  if (!hasBomWorkspaceKey) {
    await run('ALTER TABLE bom ADD COLUMN workspaceKey TEXT');
    await run("UPDATE bom SET workspaceKey = 'legacy-default' WHERE workspaceKey IS NULL");
  }
  const hasBomExternalProductId = bomCols && bomCols.find(c => c && c.name === 'externalProductId');
  if (!hasBomExternalProductId) {
    await run('ALTER TABLE bom ADD COLUMN externalProductId TEXT');
    await run('UPDATE bom SET externalProductId = productId WHERE externalProductId IS NULL');
  }
  const hasBomOrganizationName = bomCols && bomCols.find(c => c && c.name === 'organizationName');
  if (!hasBomOrganizationName) {
    await run('ALTER TABLE bom ADD COLUMN organizationName TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS bom_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productId TEXT,
    sku TEXT,
    quantity INTEGER
  )`);

  const bomComponentCols = await all("PRAGMA table_info('bom_components')");
  const hasBomComponentWorkspaceKey = bomComponentCols && bomComponentCols.find(c => c && c.name === 'workspaceKey');
  if (!hasBomComponentWorkspaceKey) {
    await run('ALTER TABLE bom_components ADD COLUMN workspaceKey TEXT');
  }
  const hasBomComponentExternalProductId = bomComponentCols && bomComponentCols.find(c => c && c.name === 'externalProductId');
  if (!hasBomComponentExternalProductId) {
    await run('ALTER TABLE bom_components ADD COLUMN externalProductId TEXT');
  }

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
  const hasIntentKey = cols && cols.find(c => c && c.name === 'intentKey');
  if (!hasIntentKey) {
    await run('ALTER TABLE reservations ADD COLUMN intentKey TEXT');
  }
  const hasReservationWorkspaceKey = cols && cols.find(c => c && c.name === 'workspaceKey');
  if (!hasReservationWorkspaceKey) {
    await run('ALTER TABLE reservations ADD COLUMN workspaceKey TEXT');
    await run("UPDATE reservations SET workspaceKey = 'legacy-default' WHERE workspaceKey IS NULL");
  }
  const hasReservationOrganizationName = cols && cols.find(c => c && c.name === 'organizationName');
  if (!hasReservationOrganizationName) {
    await run('ALTER TABLE reservations ADD COLUMN organizationName TEXT');
  }
  const hasReservationOwnerUid = cols && cols.find(c => c && c.name === 'ownerUid');
  if (!hasReservationOwnerUid) {
    await run('ALTER TABLE reservations ADD COLUMN ownerUid TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS work_orders (
    id TEXT PRIMARY KEY,
    productId TEXT,
    quantity INTEGER,
    dueDate TEXT,
    status TEXT
  )`);

  const workOrderCols = await all("PRAGMA table_info('work_orders')");
  const hasWorkOrderWorkspaceKey = workOrderCols && workOrderCols.find(c => c && c.name === 'workspaceKey');
  if (!hasWorkOrderWorkspaceKey) {
    await run('ALTER TABLE work_orders ADD COLUMN workspaceKey TEXT');
    await run("UPDATE work_orders SET workspaceKey = 'legacy-default' WHERE workspaceKey IS NULL");
  }
  const hasWorkOrderOrganizationName = workOrderCols && workOrderCols.find(c => c && c.name === 'organizationName');
  if (!hasWorkOrderOrganizationName) {
    await run('ALTER TABLE work_orders ADD COLUMN organizationName TEXT');
  }
  const hasWorkOrderOwnerUid = workOrderCols && workOrderCols.find(c => c && c.name === 'ownerUid');
  if (!hasWorkOrderOwnerUid) {
    await run('ALTER TABLE work_orders ADD COLUMN ownerUid TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS demand_signals (
    id TEXT PRIMARY KEY,
    workspaceKey TEXT,
    organizationName TEXT,
    ownerUid TEXT,
    sourceModule TEXT,
    productId TEXT,
    recommendedQty INTEGER,
    demandWindow TEXT,
    confidence REAL,
    pressureLabel TEXT,
    summary TEXT,
    updatedAt TEXT
  )`);

  const demandSignalCols = await all("PRAGMA table_info('demand_signals')");
  const hasOrganizationName = demandSignalCols && demandSignalCols.find(c => c && c.name === 'organizationName');
  if (!hasOrganizationName) {
    await run('ALTER TABLE demand_signals ADD COLUMN organizationName TEXT');
  }
  const hasOwnerUid = demandSignalCols && demandSignalCols.find(c => c && c.name === 'ownerUid');
  if (!hasOwnerUid) {
    await run('ALTER TABLE demand_signals ADD COLUMN ownerUid TEXT');
  }

  await run(`CREATE TABLE IF NOT EXISTS inventory_locations (
    id TEXT PRIMARY KEY,
    workspaceKey TEXT NOT NULL,
    code TEXT NOT NULL,
    locationType TEXT NOT NULL,
    status TEXT NOT NULL,
    capacity INTEGER,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    UNIQUE(workspaceKey, code)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS temporary_receiving_keys (
    id TEXT PRIMARY KEY,
    keyCode TEXT NOT NULL UNIQUE,
    workspaceKey TEXT NOT NULL,
    organizationName TEXT,
    ownerUid TEXT,
    upc TEXT NOT NULL,
    sku TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    palletReference TEXT,
    receivingLocation TEXT,
    destinationLocation TEXT,
    status TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    putAwayAt TEXT
  )`);

  await run(`CREATE TABLE IF NOT EXISTS inventory_movements (
    id TEXT PRIMARY KEY,
    workspaceKey TEXT NOT NULL,
    movementType TEXT NOT NULL,
    inventoryId TEXT,
    trkId TEXT,
    sku TEXT NOT NULL,
    upc TEXT,
    quantity INTEGER NOT NULL,
    fromLocation TEXT,
    toLocation TEXT,
    actorUid TEXT,
    reason TEXT,
    createdAt TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS product_catalog (
    workspaceKey TEXT NOT NULL,
    sku TEXT NOT NULL,
    upc TEXT,
    description TEXT,
    unitWeight REAL NOT NULL,
    caseQuantity INTEGER NOT NULL,
    highValue INTEGER NOT NULL,
    sourceSystem TEXT,
    updatedAt TEXT NOT NULL,
    PRIMARY KEY(workspaceKey, sku)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS fulfillment_orders (
    id TEXT PRIMARY KEY,
    workspaceKey TEXT NOT NULL,
    organizationName TEXT,
    ownerUid TEXT,
    externalOrderId TEXT,
    status TEXT NOT NULL,
    planJson TEXT NOT NULL,
    highValueVerificationJson TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS fulfillment_audit (
    id TEXT PRIMARY KEY,
    workspaceKey TEXT NOT NULL,
    fulfillmentOrderId TEXT NOT NULL,
    eventType TEXT NOT NULL,
    actorUid TEXT,
    detailsJson TEXT,
    createdAt TEXT NOT NULL
  )`);
}

module.exports = { db, run, all, get, init };
