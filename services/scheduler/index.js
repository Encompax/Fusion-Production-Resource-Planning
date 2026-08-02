// Scheduler that attempts to reserve components using BOM and inventory
const BomRepo = require('../repo/bom');
const InventoryRepo = require('../repo/inventory');
const Reservations = require('../repo/reservations');
const DemandSignals = require('../repo/demandSignals');
const { requireFusionOperatingModel } = require('../../packages/shared');

function buildIntentKey(request) {
  const workspaceKey = String(request.workspaceKey || 'default').trim().toLowerCase();
  const productId = String(request.productId || 'unknown-product').trim().toLowerCase();
  const dueDate = String(request.dueDate || 'open').trim().toLowerCase();
  const operatingModel = String(request.operatingModel || request.fusionOperatingModel || 'unconfigured').trim().toLowerCase();
  return `plan::${workspaceKey}::${operatingModel}::${productId}::${dueDate}`;
}

async function reserveInventory(lines, request, intentKey, reservationScope) {
  const receipts = await InventoryRepo.listAll(request.workspaceKey || null);
  const reserved = [];
  const shortages = [];

  for (const line of lines) {
    let remaining = Number(line.requiredQty || 0);
    for (const receipt of receipts.filter((item) => item.sku === line.sku)) {
      if (remaining <= 0) break;
      const reservedForReceipt = await Reservations.totalReservedForInventory(receipt.id, request.workspaceKey || null);
      const free = Math.max(0, Number(receipt.quantity || 0) - reservedForReceipt);
      if (free <= 0) continue;
      const take = Math.min(free, remaining);
      await Reservations.createReservation(receipt.id, line.sku, take, request.productId, intentKey, reservationScope);
      reserved.push({ sku: line.sku, inventoryId: receipt.id, reserved: take });
      remaining -= take;
    }
    if (remaining > 0) shortages.push({ sku: line.sku, required: line.requiredQty, missing: remaining });
  }

  return { reserved, shortages };
}

function describeGovernanceNeed({ shortages, forecastSignal }) {
  const hasShortages = shortages.length > 0;
  const pressureLabel = String(forecastSignal?.pressureLabel || '').toLowerCase();
  const confidence = Number(forecastSignal?.confidence || 0);

  if (hasShortages && (pressureLabel === 'critical' || confidence >= 0.85)) {
    return {
      riskLevel: 'high',
      route: 'council_review',
      title: 'Critical shortage against forecast-driven build pressure',
      summary: 'Forecast pressure is elevated and required components are missing. Route this plan through Encompax council review before release.'
    };
  }

  if (hasShortages) {
    return {
      riskLevel: 'medium',
      route: 'governed_review',
      title: 'Shortage review required before work release',
      summary: 'The plan has missing components. Operators should review substitutions, expedites, or rescheduling before execution.'
    };
  }

  if (pressureLabel === 'critical' || confidence >= 0.85) {
    return {
      riskLevel: 'medium',
      route: 'governed_watch',
      title: 'High-confidence demand posture detected',
      summary: 'Materials are currently available, but forecast pressure is elevated. Keep this plan in active operator review.'
    };
  }

  return {
    riskLevel: 'low',
    route: 'operator_safe',
    title: 'Planning lane is materially ready',
    summary: 'Current material posture supports the requested work without a visible shortage exception.'
  };
}

async function plan(request) {
  if (!request || !request.productId || !request.quantity) {
    throw new Error('missing productId or quantity');
  }

  const operatingModel = requireFusionOperatingModel(request.operatingModel || request.fusionOperatingModel);
  const intentKey = request.intentKey || buildIntentKey({ ...request, operatingModel: operatingModel.key });
  await Reservations.releaseReservationsByIntentKey(intentKey);
  const reservationScope = {
    workspaceKey: request.workspaceKey || 'legacy-default',
    organizationName: request.organizationName || null,
    ownerUid: request.ownerUid || null
  };

  const forecastSignal =
    request.forecastSignal ||
    await DemandSignals.getLatestDemandSignal(request.productId, request.workspaceKey || null);

  let bom = null;
  let inventoryLines;
  if (operatingModel.key === 'manufacturing') {
    bom = await BomRepo.getBom(request.productId, request.workspaceKey || null);
    if (!bom) throw new Error('BOM not found for product ' + request.productId);
    inventoryLines = bom.components.map((component) => ({
      sku: component.sku,
      requiredQty: Number(component.quantity || 0) * Number(request.quantity)
    }));
  } else {
    inventoryLines = [{ sku: request.productId, requiredQty: Number(request.quantity) }];
  }

  const { reserved, shortages } = await reserveInventory(inventoryLines, request, intentKey, reservationScope);
  const suggestedMode = operatingModel.key === 'manufacturing' ? 'production' : 'picking';
  const governanceRecommendation = describeGovernanceNeed({ shortages, forecastSignal });
  const productionRate = Math.max(1, Number(request.unitsPerHour || 10));
  const schedule = operatingModel.key === 'manufacturing'
    ? [
        { step: 'allocate_raw_materials', earliestStart: new Date().toISOString() },
        { step: 'run_product_line', productLine: request.productLine || null, unitsPerHour: productionRate, estimatedHours: Math.ceil(Number(request.quantity) / productionRate) },
        { step: 'release_to_kardia_qc', destinationModule: 'kardia' },
        { step: 'release_approved_output', destinationModule: 'sil', destinationType: request.finishedGoodsDestination || 'staging_or_finished_goods', dueDate: request.dueDate || null }
      ]
    : [
        { step: 'allocate_finished_goods', earliestStart: new Date().toISOString() },
        { step: 'pick_order', estimatedUnits: Number(request.quantity) },
        { step: 'release_to_pallet_prep_or_staging', destinationModule: 'sil', destinationType: 'pallet_prep_or_staging', dueDate: request.dueDate || null }
      ];

  return {
    request: {
      ...request,
      operatingModel: operatingModel.key,
      intentKey
    },
    intentKey,
    suggestedMode,
    operatingModel,
    multiSiteSupported: false,
    reserved,
    shortages,
    forecastPosture: forecastSignal
      ? {
          workspaceKey: forecastSignal.workspaceKey || request.workspaceKey || null,
          organizationName: forecastSignal.organizationName || request.organizationName || null,
          sourceModule: forecastSignal.sourceModule,
          recommendedQty: Number(forecastSignal.recommendedQty || 0),
          demandWindow: forecastSignal.demandWindow || null,
          confidence: Number(forecastSignal.confidence || 0),
          pressureLabel: forecastSignal.pressureLabel || 'watch',
          summary: forecastSignal.summary || ''
        }
      : null,
    governanceRecommendation,
    schedule
  };
}

module.exports = { buildIntentKey, plan };
