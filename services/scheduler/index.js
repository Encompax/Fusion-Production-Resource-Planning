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
    const available = await InventoryRepo.totalAvailable(comp.sku);
    const reserved = await Reservations.totalReserved(comp.sku);
    const free = Math.max(0, available - reserved);
    if (free >= requiredQty) {
      // reserve full
      await Reservations.createReservation(comp.sku, requiredQty, request.productId);
      needed.push({ sku: comp.sku, reserved: requiredQty });
    } else if (free > 0) {
      // partially reserve
      await Reservations.createReservation(comp.sku, free, request.productId);
      needed.push({ sku: comp.sku, reserved: free });
      shortages.push({ sku: comp.sku, required: requiredQty, missing: requiredQty - free });
    } else {
      shortages.push({ sku: comp.sku, required: requiredQty, missing: requiredQty });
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
