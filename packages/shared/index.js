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
