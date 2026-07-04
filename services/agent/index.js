class GovernanceAgent {
  constructor(options = {}) {
    this.name = options.name || 'FusionAgent';
    this.mode = options.mode || process.env.AGENT_MODE || 'stub';
  }

  async handleIntent(message) {
    return {
      agent: this.name,
      mode: this.mode,
      received: Boolean(message),
      response: 'Agent scaffold is ready. Connect to governance workflows next.'
    };
  }
}

module.exports = GovernanceAgent;
