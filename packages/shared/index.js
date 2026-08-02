const domainTypes = {
  planning: 'planning',
  inventory: 'inventory',
  procurement: 'procurement',
  production: 'production',
  governance: 'governance'
};

const fusionOperatingModels = Object.freeze({
  manufacturing: Object.freeze({
    key: 'manufacturing',
    label: 'Manufacturing',
    inboundInventoryType: 'raw_material',
    planningMethod: 'bom_and_line_rate',
    releaseSequence: Object.freeze(['kardia_qc', 'sil_staging_or_finished_goods'])
  }),
  distribution: Object.freeze({
    key: 'distribution',
    label: 'Distribution center',
    inboundInventoryType: 'finished_goods',
    planningMethod: 'inventory_order_fulfillment',
    releaseSequence: Object.freeze(['sil_pallet_prep_or_staging'])
  })
});

function normalizeFusionOperatingModel(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return fusionOperatingModels[normalized] ? normalized : null;
}

function requireFusionOperatingModel(value) {
  const normalized = normalizeFusionOperatingModel(value);
  if (!normalized) {
    throw new Error('Fusion requires one organization operating model: manufacturing or distribution');
  }
  return fusionOperatingModels[normalized];
}

const moduleAgentSeatTemplates = {
  fusion: {
    moduleKey: 'fusion',
    moduleLabel: 'Fusion',
    seatId: 'fusion-planner-seat',
    seatLabel: 'Fusion Planner Seat',
    panelTitle: 'Governed planning lane',
    modelVersion: 'Fusion-v01',
    reviewLane: 'Planning Review Desk',
    executionMode: 'advisory_only',
    chatEnabled: true,
    capabilities: [
      'Summarize material readiness for a single workspace',
      'Highlight shortages, reservation pressure, and work-order blockers',
      'Route elevated exceptions into governance review before release'
    ]
  },
  iris: {
    moduleKey: 'iris',
    moduleLabel: 'Iris',
    seatId: 'iris-finance-seat',
    seatLabel: 'Iris Finance Seat',
    panelTitle: 'Governed finance review lane',
    modelVersion: 'Iris-v01',
    reviewLane: 'Finance Review Desk',
    executionMode: 'advisory_only',
    chatEnabled: true,
    capabilities: [
      'Summarize budget posture and control drift by workspace',
      'Highlight variance, approval friction, and escalation pressure',
      'Route elevated finance exceptions into governance review before release'
    ]
  }
};

function createAgentMessage(payload) {
  return {
    kind: 'agent.request',
    timestamp: new Date().toISOString(),
    payload
  };
}

function createModuleAgentSeat(moduleKey, overrides = {}) {
  const template = moduleAgentSeatTemplates[moduleKey] || {
    moduleKey,
    moduleLabel: moduleKey,
    seatId: `${moduleKey}-seat`,
    seatLabel: `${moduleKey} governed seat`,
    panelTitle: 'Governed agent lane',
    modelVersion: `${moduleKey}-v01`,
    reviewLane: 'Governance Review Desk',
    executionMode: 'advisory_only',
    chatEnabled: true,
    capabilities: []
  };

  return {
    ...template,
    ...overrides
  };
}

function buildWorkspaceAgentSeat(moduleKey, options = {}) {
  const pendingGovernanceCount = Number(options.pendingGovernanceCount || 0);
  const shortageRiskCount = Number(options.shortageRiskCount || 0);
  const demandSignalCount = Number(options.demandSignalCount || 0);
  const openWorkOrderCount = Number(options.openWorkOrderCount || 0);
  const reservationCount = Number(options.reservationCount || 0);

  let statusLabel = 'Workspace context connected';
  let governanceState = 'operator_safe';
  let postureTone = 'ready';
  let operatorSummary = 'The governed seat is attached to the workspace and ready to summarize planning posture.';
  let recommendedActions = [
    'Use the seat to summarize current readiness before widening execution scope.',
    'Keep planning advice visible to operators before enabling any deeper automation.'
  ];

  if (pendingGovernanceCount > 0) {
    statusLabel = 'Governance review active';
    governanceState = 'pending_review';
    postureTone = 'warning';
    operatorSummary = 'Open governance cases are waiting for review, so the seat should keep recommendations advisory and release-safe.';
    recommendedActions = [
      'Review pending exceptions before releasing new work intent.',
      'Use the seat to summarize the current risk queue for operators and reviewers.'
    ];
  } else if (shortageRiskCount > 0 || reservationCount > 0) {
    statusLabel = 'Material pressure visible';
    governanceState = 'watch';
    postureTone = 'warning';
    operatorSummary = 'Reservation or shortage pressure is present, so the seat should keep planners focused on readiness before release.';
    recommendedActions = [
      'Ask the seat to summarize shortage posture for the current product or lane.',
      'Validate allocation pressure before advancing work-order execution.'
    ];
  } else if (demandSignalCount > 0 || openWorkOrderCount > 0) {
    statusLabel = 'Planning lane active';
    governanceState = 'advisory';
    postureTone = 'ready';
    operatorSummary = 'The workspace already has live planning context, so the seat can summarize active signals, open work, and next-safe actions.';
    recommendedActions = [
      'Use the seat to summarize open work-order posture for the current workspace.',
      'Cross-check Marengo demand pressure before committing new production timing.'
    ];
  }

  return createModuleAgentSeat(moduleKey, {
    workspaceKey: options.workspaceKey || null,
    organizationName: options.organizationName || null,
    ownerUid: options.ownerUid || null,
    statusLabel,
    governanceState,
    postureTone,
    operatorSummary,
    recommendedActions,
    snapshot: {
      receiptCount: Number(options.receiptCount || 0),
      skuCount: Number(options.skuCount || 0),
      reservationCount,
      openWorkOrderCount,
      demandSignalCount,
      pendingGovernanceCount,
      shortageRiskCount
    },
    lastSnapshotAt: options.lastSnapshotAt || new Date().toISOString()
  });
}

module.exports = {
  domainTypes,
  fusionOperatingModels,
  normalizeFusionOperatingModel,
  requireFusionOperatingModel,
  moduleAgentSeatTemplates,
  createAgentMessage,
  createModuleAgentSeat,
  buildWorkspaceAgentSeat
};

// JSON-like schemas for early domain modeling
module.exports.schemas = {
  InventoryItem: {
    id: 'string',
    sku: 'string',
    quantity: 'number',
    location: 'string',
    receivedAt: 'string',
    metadata: 'object'
  },
  BOM: {
    productId: 'string',
    components: [
      {
        sku: 'string',
        quantity: 'number'
      }
    ]
  },
  WorkOrder: {
    id: 'string',
    productId: 'string',
    quantity: 'number',
    dueDate: 'string',
    status: 'string'
  },
  ScheduleRequest: {
    productId: 'string',
    quantity: 'number',
    dueDate: 'string',
    operatingModel: 'string' // manufacturing | distribution
  },
  ModuleAgentSeat: {
    moduleKey: 'string',
    moduleLabel: 'string',
    seatId: 'string',
    seatLabel: 'string',
    panelTitle: 'string',
    modelVersion: 'string',
    reviewLane: 'string',
    executionMode: 'string',
    chatEnabled: 'boolean',
    capabilities: ['string'],
    workspaceKey: 'string',
    organizationName: 'string',
    ownerUid: 'string',
    statusLabel: 'string',
    governanceState: 'string',
    postureTone: 'string',
    operatorSummary: 'string',
    recommendedActions: ['string'],
    snapshot: 'object',
    lastSnapshotAt: 'string'
  }
};
