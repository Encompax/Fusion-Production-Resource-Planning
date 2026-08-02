const { v4: uuidv4 } = require('uuid');
const { all, get, run } = require('../db');
const Inventory = require('./inventory');

const LIGHT_ITEM_WEIGHT_THRESHOLD = 5;

function requireWorkspace(scope = {}) {
  const workspaceKey = String(scope.workspaceKey || '').trim();
  if (!workspaceKey) throw new Error('workspaceKey required');
  return workspaceKey;
}

function normalizeSku(value) {
  const sku = String(value || '').trim().toUpperCase();
  if (!sku) throw new Error('SKU required');
  return sku;
}

async function upsertProducts(products, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  if (!Array.isArray(products) || !products.length) throw new Error('at least one product required');
  const updatedAt = new Date().toISOString();
  const saved = [];
  for (const input of products) {
    const product = {
      workspaceKey,
      sku: normalizeSku(input.sku),
      upc: String(input.upc || '').trim() || null,
      description: String(input.description || '').trim() || null,
      unitWeight: Number(input.unitWeight),
      caseQuantity: Number(input.caseQuantity || 1),
      highValue: input.highValue === true || String(input.highValue).toLowerCase() === 'true',
      sourceSystem: String(input.sourceSystem || 'connected_product_data').trim(),
      updatedAt
    };
    if (!Number.isFinite(product.unitWeight) || product.unitWeight < 0) throw new Error(`invalid unit weight for ${product.sku}`);
    if (!Number.isInteger(product.caseQuantity) || product.caseQuantity < 1) throw new Error(`invalid case quantity for ${product.sku}`);
    await run(`INSERT INTO product_catalog
      (workspaceKey, sku, upc, description, unitWeight, caseQuantity, highValue, sourceSystem, updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(workspaceKey, sku) DO UPDATE SET
        upc=excluded.upc, description=excluded.description, unitWeight=excluded.unitWeight,
        caseQuantity=excluded.caseQuantity, highValue=excluded.highValue,
        sourceSystem=excluded.sourceSystem, updatedAt=excluded.updatedAt`,
      [workspaceKey, product.sku, product.upc, product.description, product.unitWeight, product.caseQuantity,
        product.highValue ? 1 : 0, product.sourceSystem, updatedAt]);
    saved.push(product);
  }
  return saved;
}

async function listProducts(workspaceKey) {
  requireWorkspace({ workspaceKey });
  const products = await all('SELECT * FROM product_catalog WHERE workspaceKey = ? ORDER BY sku ASC', [workspaceKey]);
  return products.map((item) => ({ ...item, highValue: !!item.highValue }));
}

async function buildPickPlan(lines, workspaceKey) {
  if (!Array.isArray(lines) || !lines.length) throw new Error('at least one order line required');
  const products = new Map((await listProducts(workspaceKey)).map((item) => [item.sku, item]));
  const inventory = await Inventory.listAll(workspaceKey);

  const plan = lines.map((line) => {
    const sku = normalizeSku(line.sku);
    const quantity = Number(line.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error(`invalid order quantity for ${sku}`);
    const product = products.get(sku);
    if (!product) throw new Error(`product master data missing for ${sku}`);
    const availableRows = inventory.filter((item) => item.sku === sku && Number(item.quantity) > 0);
    const availableQuantity = availableRows.reduce((sum, item) => sum + Number(item.quantity), 0);
    const eachQuantity = quantity % product.caseQuantity;
    return {
      sku, upc: product.upc, description: product.description, quantity,
      unitWeight: Number(product.unitWeight), totalWeight: Number(product.unitWeight) * quantity,
      caseQuantity: Number(product.caseQuantity), fullCaseCount: Math.floor(quantity / product.caseQuantity), eachQuantity,
      highValue: !!product.highValue,
      boxedItemConsolidation: eachQuantity > 0 && Number(product.unitWeight) <= LIGHT_ITEM_WEIGHT_THRESHOLD,
      availableQuantity,
      shortageQuantity: Math.max(0, quantity - availableQuantity),
      suggestedPickLocations: availableRows.map((item) => ({ inventoryId: item.id, location: item.location, availableQuantity: Number(item.quantity) }))
    };
  });

  plan.sort((a, b) => b.unitWeight - a.unitWeight || b.totalWeight - a.totalWeight || a.sku.localeCompare(b.sku));
  return plan.map((item, index) => ({ ...item, pickSequence: index + 1, palletLayer: index === 0 ? 'base' : 'stack' }));
}

async function createFulfillmentOrder(input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const pickPlan = await buildPickPlan(input.lines, workspaceKey);
  const now = new Date().toISOString();
  const order = {
    id: uuidv4(), workspaceKey, organizationName: scope.organizationName || null, ownerUid: scope.ownerUid || null,
    externalOrderId: String(input.externalOrderId || '').trim() || null,
    status: pickPlan.some((item) => item.shortageQuantity > 0) ? 'shortage_review' : 'picking',
    pickPlan,
    highValueSkus: pickPlan.filter((item) => item.highValue).map((item) => ({ sku: item.sku, expectedQuantity: item.quantity })),
    highValueVerification: [], createdAt: now, updatedAt: now
  };
  await run(`INSERT INTO fulfillment_orders
    (id, workspaceKey, organizationName, ownerUid, externalOrderId, status, planJson, highValueVerificationJson, createdAt, updatedAt)
    VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [order.id, workspaceKey, order.organizationName, order.ownerUid, order.externalOrderId, order.status,
      JSON.stringify(order.pickPlan), JSON.stringify([]), now, now]);
  await appendAudit(order, 'fulfillment_order_created', scope.ownerUid, { status: order.status, highValueSkus: order.highValueSkus });
  return order;
}

function hydrateOrder(row) {
  if (!row) return null;
  const pickPlan = JSON.parse(row.planJson || '[]');
  return {
    ...row, pickPlan,
    highValueSkus: pickPlan.filter((item) => item.highValue).map((item) => ({ sku: item.sku, expectedQuantity: item.quantity })),
    highValueVerification: JSON.parse(row.highValueVerificationJson || '[]')
  };
}

async function listFulfillmentOrders(workspaceKey) {
  requireWorkspace({ workspaceKey });
  return (await all('SELECT * FROM fulfillment_orders WHERE workspaceKey = ? ORDER BY createdAt DESC', [workspaceKey])).map(hydrateOrder);
}

async function completePicking(orderId, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const order = hydrateOrder(await get('SELECT * FROM fulfillment_orders WHERE id = ? AND workspaceKey = ?', [orderId, workspaceKey]));
  if (!order) throw new Error('fulfillment order not found');
  if (order.status === 'shortage_review') throw new Error('shortage review must be resolved before pick completion');
  const status = order.highValueSkus.length ? 'awaiting_hv_verification' : 'ready_for_pallet_prep';
  const updatedAt = new Date().toISOString();
  await run('UPDATE fulfillment_orders SET status = ?, updatedAt = ? WHERE id = ? AND workspaceKey = ?', [status, updatedAt, orderId, workspaceKey]);
  await appendAudit(order, 'picking_completed', scope.ownerUid, { status });
  return { ...order, status, updatedAt };
}

async function verifyHighValue(orderId, input, scope = {}) {
  const workspaceKey = requireWorkspace(scope);
  const order = hydrateOrder(await get('SELECT * FROM fulfillment_orders WHERE id = ? AND workspaceKey = ?', [orderId, workspaceKey]));
  if (!order) throw new Error('fulfillment order not found');
  if (order.status !== 'awaiting_hv_verification') throw new Error('order is not awaiting HV verification');
  const scans = Array.isArray(input.verifications) ? input.verifications : [];
  const verified = order.highValueSkus.map((expected) => {
    const scan = scans.find((item) => normalizeSku(item.sku) === expected.sku);
    if (!scan || Number(scan.quantity) !== expected.expectedQuantity) throw new Error(`HV verification incomplete for ${expected.sku}`);
    return { sku: expected.sku, quantity: expected.expectedQuantity, verifiedBy: scope.ownerUid || null, verifiedAt: new Date().toISOString() };
  });
  const updatedAt = new Date().toISOString();
  await run('UPDATE fulfillment_orders SET status = ?, highValueVerificationJson = ?, updatedAt = ? WHERE id = ? AND workspaceKey = ?',
    ['ready_for_pallet_prep', JSON.stringify(verified), updatedAt, orderId, workspaceKey]);
  await appendAudit(order, 'high_value_verified', scope.ownerUid, { verified });
  return { ...order, status: 'ready_for_pallet_prep', highValueVerification: verified, updatedAt };
}

async function appendAudit(order, eventType, actorUid, details) {
  await run('INSERT INTO fulfillment_audit (id, workspaceKey, fulfillmentOrderId, eventType, actorUid, detailsJson, createdAt) VALUES (?,?,?,?,?,?,?)',
    [uuidv4(), order.workspaceKey, order.id, eventType, actorUid || null, JSON.stringify(details || {}), new Date().toISOString()]);
}

async function listAudit(workspaceKey, orderId = null) {
  requireWorkspace({ workspaceKey });
  return orderId
    ? all('SELECT * FROM fulfillment_audit WHERE workspaceKey = ? AND fulfillmentOrderId = ? ORDER BY createdAt DESC', [workspaceKey, orderId])
    : all('SELECT * FROM fulfillment_audit WHERE workspaceKey = ? ORDER BY createdAt DESC', [workspaceKey]);
}

module.exports = {
  LIGHT_ITEM_WEIGHT_THRESHOLD,
  buildPickPlan,
  completePicking,
  createFulfillmentOrder,
  listAudit,
  listFulfillmentOrders,
  listProducts,
  upsertProducts,
  verifyHighValue
};
