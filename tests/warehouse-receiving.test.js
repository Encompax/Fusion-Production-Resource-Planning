const test = require('node:test');
const assert = require('node:assert/strict');

const DB = require('../services/db');
const Inventory = require('../services/repo/inventory');
const Warehouse = require('../services/repo/warehouse');

test('TRK receiving remains unavailable until put-away and records traceability', async () => {
  await DB.init();
  const suffix = Date.now();
  const scope = { workspaceKey: `trk-${suffix}`, organizationName: 'TRK Org', ownerUid: 'receiver-1' };
  await Warehouse.createLocation({ code: 'FG-A-01', locationType: 'finished_goods', capacity: 100 }, scope);

  const trk = await Warehouse.createTemporaryReceivingKey({
    upc: '012345678905', sku: `FG-${suffix}`, quantity: 24,
    palletReference: 'PALLET-100', receivingLocation: 'RECEIVING'
  }, scope);

  assert.match(trk.keyCode, /^TRK-[A-Z0-9]{12}$/);
  assert.equal(trk.status, 'open');
  assert.equal((await Inventory.listAll(scope.workspaceKey)).length, 0);

  const putAway = await Warehouse.putAwayTemporaryReceivingKey(trk.keyCode, { destinationLocation: 'FG-A-01' }, scope);
  const inventory = await Inventory.listAll(scope.workspaceKey);
  const movements = await Warehouse.listMovements(scope.workspaceKey);

  assert.equal(putAway.status, 'put_away');
  assert.equal(inventory.length, 1);
  assert.equal(inventory[0].sku, trk.sku);
  assert.equal(inventory[0].quantity, 24);
  assert.equal(inventory[0].location, 'FG-A-01');
  assert.deepEqual(movements.map((item) => item.movementType).sort(), ['receive_trk', 'trk_putaway']);

  const adjusted = await Warehouse.adjustInventory({
    inventoryId: inventory[0].id,
    quantityDelta: -2,
    reason: 'Cycle count correction'
  }, scope);
  assert.equal(adjusted.quantity, 22);
  assert.equal((await Warehouse.listMovements(scope.workspaceKey))[0].movementType, 'inventory_adjustment');

  await assert.rejects(
    Warehouse.adjustInventory({ inventoryId: inventory[0].id, quantityDelta: -100, reason: 'Invalid correction' }, scope),
    /cannot make inventory negative/
  );

  await assert.rejects(
    Warehouse.putAwayTemporaryReceivingKey(trk.keyCode, { destinationLocation: 'FG-A-01' }, scope),
    /already been put away/
  );
});

test('locations and TRKs are isolated by organization workspace', async () => {
  await DB.init();
  const suffix = Date.now();
  const scopeA = { workspaceKey: `warehouse-a-${suffix}`, ownerUid: 'a' };
  const scopeB = { workspaceKey: `warehouse-b-${suffix}`, ownerUid: 'b' };
  await Warehouse.createLocation({ code: 'A-01', locationType: 'pick' }, scopeA);
  await Warehouse.createLocation({ code: 'B-01', locationType: 'pick' }, scopeB);
  const trkA = await Warehouse.createTemporaryReceivingKey({ upc: '111111111111', sku: 'FG-A', quantity: 2 }, scopeA);
  await Warehouse.createTemporaryReceivingKey({ upc: '222222222222', sku: 'FG-B', quantity: 3 }, scopeB);

  assert.deepEqual((await Warehouse.listLocations(scopeA.workspaceKey)).map((item) => item.code), ['A-01']);
  assert.deepEqual((await Warehouse.listTemporaryReceivingKeys(scopeA.workspaceKey)).map((item) => item.keyCode), [trkA.keyCode]);
  assert.equal(await Warehouse.findTemporaryReceivingKey(trkA.keyCode, scopeB.workspaceKey), undefined);
});
