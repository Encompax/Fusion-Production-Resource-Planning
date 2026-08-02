const test = require('node:test');
const assert = require('node:assert/strict');

const DB = require('../services/db');
const Inventory = require('../services/repo/inventory');
const Fulfillment = require('../services/repo/fulfillment');

test('pick plans place heavy products first and flag light partial cases for boxed consolidation', async () => {
  await DB.init();
  const suffix = Date.now();
  const scope = { workspaceKey: `fulfillment-${suffix}`, organizationName: 'Distribution Org', ownerUid: 'picker-1' };
  await Fulfillment.upsertProducts([
    { sku: 'HEAVY-BASE', unitWeight: 42, caseQuantity: 4, highValue: false, sourceSystem: 'customer-wms' },
    { sku: 'LIGHT-EACH', unitWeight: 1.5, caseQuantity: 12, highValue: false, sourceSystem: 'customer-wms' },
    { sku: 'HV-MID', unitWeight: 8, caseQuantity: 2, highValue: true, sourceSystem: 'customer-wms' }
  ], scope);
  await Inventory.addInventory({ workspaceKey: scope.workspaceKey, sku: 'HEAVY-BASE', quantity: 20, location: 'PICK-01' });
  await Inventory.addInventory({ workspaceKey: scope.workspaceKey, sku: 'LIGHT-EACH', quantity: 30, location: 'PICK-02' });
  await Inventory.addInventory({ workspaceKey: scope.workspaceKey, sku: 'HV-MID', quantity: 10, location: 'HV-CAGE' });

  const order = await Fulfillment.createFulfillmentOrder({
    externalOrderId: 'ORDER-100',
    lines: [
      { sku: 'LIGHT-EACH', quantity: 13 },
      { sku: 'HV-MID', quantity: 2 },
      { sku: 'HEAVY-BASE', quantity: 4 }
    ]
  }, scope);

  assert.deepEqual(order.pickPlan.map((item) => item.sku), ['HEAVY-BASE', 'HV-MID', 'LIGHT-EACH']);
  assert.equal(order.pickPlan[0].palletLayer, 'base');
  assert.equal(order.pickPlan[2].eachQuantity, 1);
  assert.equal(order.pickPlan[2].boxedItemConsolidation, true);
  assert.equal(order.pickPlan[2].suggestedPickLocations[0].location, 'PICK-02');
  assert.deepEqual(order.highValueSkus, [{ sku: 'HV-MID', expectedQuantity: 2 }]);
});

test('high-value SKUs block pallet-prep release until end-of-order verification', async () => {
  await DB.init();
  const suffix = Date.now();
  const scope = { workspaceKey: `hv-${suffix}`, ownerUid: 'picker-2' };
  await Fulfillment.upsertProducts([{ sku: 'HV-ITEM', unitWeight: 10, caseQuantity: 1, highValue: true }], scope);
  await Inventory.addInventory({ workspaceKey: scope.workspaceKey, sku: 'HV-ITEM', quantity: 5, location: 'HV-01' });
  const order = await Fulfillment.createFulfillmentOrder({ lines: [{ sku: 'HV-ITEM', quantity: 2 }] }, scope);

  const picked = await Fulfillment.completePicking(order.id, scope);
  assert.equal(picked.status, 'awaiting_hv_verification');
  await assert.rejects(
    Fulfillment.verifyHighValue(order.id, { verifications: [{ sku: 'HV-ITEM', quantity: 1 }] }, scope),
    /HV verification incomplete/
  );

  const verified = await Fulfillment.verifyHighValue(order.id, { verifications: [{ sku: 'HV-ITEM', quantity: 2 }] }, scope);
  assert.equal(verified.status, 'ready_for_pallet_prep');
  assert.equal(verified.highValueVerification[0].verifiedBy, 'picker-2');
  assert.deepEqual((await Fulfillment.listAudit(scope.workspaceKey, order.id)).map((item) => item.eventType),
    ['high_value_verified', 'picking_completed', 'fulfillment_order_created']);
});
