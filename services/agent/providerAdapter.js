function getProviderStatus(provider = 'stub') {
  return {
    provider: 'stub',
    enabled: true,
    mode: 'dry-run',
    available: true,
    liveModelCallsEnabled: false
  };
}

function dispatchReview(input = {}) {
  const provider = 'stub';
  const riskLevel = input.riskLevel || 'medium';
  const decision = riskLevel === 'high' ? 'review_required' : 'approve';

  return {
    provider,
    decision,
    rationale: `Provider ${provider} reviewed ${input.context?.productId || 'unknown'} at ${riskLevel} risk.`,
    recommendedAction: decision === 'review_required' ? 'send_to_council' : 'proceed'
  };
}

module.exports = {
  getProviderStatus,
  dispatchReview
};
