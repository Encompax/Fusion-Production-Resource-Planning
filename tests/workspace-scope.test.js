const test = require('node:test');
const assert = require('node:assert/strict');

const DB = require('../services/db');
const Inventory = require('../services/repo/inventory');
const Reservations = require('../services/repo/reservations');
const WorkOrders = require('../services/repo/workorders');

test('workspace-scoped inventory, reservations, and work orders stay isolated per org', async () => {
  await DB.init();

  const suffix = Date.now();
  const workspaceA = `scope-a-${suffix}`;
  const workspaceB = `scope-b-${suffix}`;
  const sku = `RM-SCOPE-${suffix}`;
  const productId = `FG-SCOPE-${suffix}`;

  const receiptA = await Inventory.addInventory({
    workspaceKey: workspaceA,
    organizationName: 'Org A',
    ownerUid: 'user-a',
    sku,
    quantity: 25,
    location: 'A1'
  });

  await Inventory.addInventory({
    workspaceKey: workspaceB,
    organizationName: 'Org B',
    ownerUid: 'user-b',
    sku,
    quantity: 70,
    location: 'B1'
  });

  await Reservations.createReservation(receiptA.id, sku, 10, productId, `intent-${suffix}`, {
    workspaceKey: workspaceA,
    organizationName: 'Org A',
    ownerUid: 'user-a'
  });

  await WorkOrders.createWorkOrder(productId, 12, '2026-08-15', {
    workspaceKey: workspaceA,
    organizationName: 'Org A',
    ownerUid: 'user-a'
  });

  await WorkOrders.createWorkOrder(productId, 18, '2026-08-16', {
    workspaceKey: workspaceB,
    organizationName: 'Org B',
    ownerUid: 'user-b'
  });

  const summaryA = await Inventory.summarizeBySku(workspaceA);
  const summaryB = await Inventory.summarizeBySku(workspaceB);
  const reservationsA = await Reservations.listReservations(null, workspaceA);
  const reservationsB = await Reservations.listReservations(null, workspaceB);
  const workOrdersA = await WorkOrders.listWorkOrders(workspaceA);
  const workOrdersB = await WorkOrders.listWorkOrders(workspaceB);

  assert.equal(summaryA.length, 1);
  assert.equal(summaryB.length, 1);
  assert.equal(Number(summaryA[0].totalQuantity), 25);
  assert.equal(Number(summaryB[0].totalQuantity), 70);
  assert.equal(reservationsA.length, 1);
  assert.equal(reservationsB.length, 0);
  assert.equal(workOrdersA.length, 1);
  assert.equal(workOrdersB.length, 1);
  assert.equal(workOrdersA[0].workspaceKey, workspaceA);
  assert.equal(workOrdersB[0].workspaceKey, workspaceB);
});
