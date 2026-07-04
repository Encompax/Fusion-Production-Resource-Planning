// Scheduler that attempts to reserve components using BOM and inventory
const BomRepo = require('../repo/bom');
const InventoryRepo = require('../repo/inventory');
const Reservations = require('../repo/reservations');

async function plan(request) {
  if (!request || !request.productId || !request.quantity) {
    throw new Error('missing productId or quantity');
  }

  const bom = await BomRepo.getBom(request.productId);
  if (!bom) {
    throw new Error('BOM not found for product ' + request.productId);
  }

  const needed = [];
  const shortages = [];

  for (const comp of bom.components) {
    const requiredQty = comp.quantity * request.quantity;
    // iterate inventory receipts to reserve from specific receipts
    const receipts = await InventoryRepo.listAll();
    let remaining = requiredQty;
    for (const r of receipts.filter(x => x.sku === comp.sku)) {
      if (remaining <= 0) break;
      const reservedForReceipt = await Reservations.totalReservedForInventory(r.id);
      const free = Math.max(0, r.quantity - reservedForReceipt);
      if (free <= 0) continue;
      const take = Math.min(free, remaining);
      await Reservations.createReservation(r.id, comp.sku, take, request.productId);
      needed.push({ sku: comp.sku, inventoryId: r.id, reserved: take });
      remaining -= take;
    }
    if (remaining > 0) {
      shortages.push({ sku: comp.sku, required: requiredQty, missing: remaining });
    }
  }

  const suggestedMode = shortages.length === 0 ? 'picking' : 'production';

  return {
    request,
    suggestedMode,
    reserved: needed,
    shortages,
    schedule: [
      { step: 'allocate_materials', earliestStart: new Date().toISOString() },
      { step: 'assign_labor', estimatedHours: Math.max(1, Math.ceil(request.quantity / 10)) },
      { step: 'execute', dueDate: request.dueDate || null }
    ]
  };
}

module.exports = { plan };
