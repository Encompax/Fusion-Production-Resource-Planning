// Very small scheduling stub that uses inventory and simple heuristics
const Inventory = require('../inventory');

function plan(request) {
  // expected request: { productId, quantity, dueDate, mode }
  if (!request || !request.productId || !request.quantity) {
    throw new Error('missing productId or quantity');
  }

  // simple heuristic: check inventory for component coverage and suggest production or picking
  const items = Inventory.list();

  // simplistic suggestion
  return {
    request,
    suggestedMode: request.mode || 'production',
    reason: 'stub: uses demand and available inventory',
    inventorySnapshot: items.slice(0, 5),
    schedule: [
      { step: 'allocate_materials', earliestStart: new Date().toISOString() },
      { step: 'assign_labor', estimatedHours: Math.max(1, Math.ceil(request.quantity / 10)) },
      { step: 'execute', dueDate: request.dueDate || null }
    ]
  };
}

module.exports = { plan };
