module.exports = {
  domainTypes: {
    planning: 'planning',
    inventory: 'inventory',
    procurement: 'procurement',
    production: 'production',
    governance: 'governance'
  },
  createAgentMessage: (payload) => ({
    kind: 'agent.request',
    timestamp: new Date().toISOString(),
    payload
  })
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
    mode: 'string' // production | picking
  }
};
