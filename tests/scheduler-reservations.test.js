const test = require('node:test');
const assert = require('node:assert/strict');

const DB = require('../services/db');
const Inventory = require('../services/repo/inventory');
const BomRepo = require('../services/repo/bom');
const Reservations = require('../services/repo/reservations');
const Scheduler = require('../services/scheduler');

test('repeated planning runs for the same work intent do not double-build reservations', async () => {
  await DB.init();

  const suffix = Date.now();
  const productId = `FG-DEDUPE-${suffix}`;
  const componentSku = `RM-DEDUPE-${suffix}`;
  const dueDate = '2026-07-31';
  const workspaceKey = `workspace-${suffix}`;

  await Inventory.addInventory({
    workspaceKey,
    sku: componentSku,
    quantity: 100,
    location: 'Test lane'
  });

  await BomRepo.createBom(productId, [{ sku: componentSku, quantity: 2 }], { workspaceKey });

  const firstPlan = await Scheduler.plan({
    workspaceKey,
    operatingModel: 'manufacturing',
    productId,
    quantity: 10,
    dueDate
  });

  const reservationsAfterFirstRun = await Reservations.listReservationsForProduct(componentSku, productId, workspaceKey);
  const firstReservedTotal = reservationsAfterFirstRun.reduce((sum, row) => sum + Number(row.quantity || 0), 0);

  const secondPlan = await Scheduler.plan({
    workspaceKey,
    operatingModel: 'manufacturing',
    productId,
    quantity: 10,
    dueDate
  });

  const reservationsAfterSecondRun = await Reservations.listReservationsForProduct(componentSku, productId, workspaceKey);
  const secondReservedTotal = reservationsAfterSecondRun.reduce((sum, row) => sum + Number(row.quantity || 0), 0);

  assert.equal(firstPlan.intentKey, secondPlan.intentKey);
  assert.equal(firstReservedTotal, 20);
  assert.equal(secondReservedTotal, 20);
  assert.equal(reservationsAfterSecondRun.length, reservationsAfterFirstRun.length);
  assert.equal(firstPlan.suggestedMode, 'production');
  assert.equal(firstPlan.schedule.at(-2).destinationModule, 'kardia');
  assert.equal(firstPlan.schedule.at(-1).destinationModule, 'sil');
});

test('distribution planning reserves finished goods and releases picks to SIL staging', async () => {
  await DB.init();

  const suffix = Date.now();
  const workspaceKey = `distribution-${suffix}`;
  const productId = `FG-DIST-${suffix}`;
  await Inventory.addInventory({ workspaceKey, sku: productId, quantity: 40, location: 'Inbound finished goods' });

  const plan = await Scheduler.plan({
    workspaceKey,
    operatingModel: 'distribution',
    productId,
    quantity: 12,
    dueDate: '2026-08-20'
  });

  assert.equal(plan.suggestedMode, 'picking');
  assert.equal(plan.operatingModel.inboundInventoryType, 'finished_goods');
  assert.equal(plan.reserved.reduce((sum, row) => sum + row.reserved, 0), 12);
  assert.equal(plan.shortages.length, 0);
  assert.equal(plan.schedule.at(-1).destinationModule, 'sil');
  assert.equal(plan.schedule.at(-1).destinationType, 'pallet_prep_or_staging');
  assert.equal(plan.multiSiteSupported, false);
});

test('planning rejects missing or combined operating models', async () => {
  await assert.rejects(
    Scheduler.plan({ workspaceKey: 'org-a', productId: 'FG-1', quantity: 1 }),
    /one organization operating model/
  );
  await assert.rejects(
    Scheduler.plan({ workspaceKey: 'org-a', operatingModel: 'manufacturing,distribution', productId: 'FG-1', quantity: 1 }),
    /one organization operating model/
  );
});
