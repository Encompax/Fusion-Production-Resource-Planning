const DEFAULT_BASE_URL = 'https://api.encompax.io';

function baseUrl() {
  return String(process.env.ENCOMPAX_GOVERNANCE_API_BASE || DEFAULT_BASE_URL).replace(/\/$/, '');
}

async function request(pathname, authorization, options = {}) {
  const response = await fetch(`${baseUrl()}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: authorization,
      'X-Encompax-Module': 'fusion',
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Encompax governance returned ${response.status}.`);
  return payload;
}

function severityFor(riskLevel) {
  const value = String(riskLevel || '').toUpperCase();
  if (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(value)) return value;
  return 'MEDIUM';
}

function toFusionCase(event) {
  const payload = event.payload || {};
  return {
    id: event.id,
    title: payload.title || 'Fusion governance review',
    category: payload.category || event.signalType,
    reviewLane: payload.reviewLane || 'Encompax Governance Council',
    riskLevel: String(event.severity || 'MEDIUM').toLowerCase(),
    route: event.routeTo,
    status: event.status === 'QUEUED_FOR_PLATFORM_REVIEW' ? 'pending_review' : String(event.status || '').toLowerCase(),
    context: { ...(payload.context || {}), workspaceKey: event.orgScope },
    reviews: (event.decisions || []).map((decision) => ({
      seat: decision.reviewerSeat,
      decision: decision.decision,
      rationale: decision.notes || '',
      timestamp: decision.executedAt
    })),
    governance: {
      requiredApprovals: event.requiredApprovals || [],
      haltExecution: event.haltExecution,
      humanOverrideRequired: event.humanOverrideRequired,
      assignedModuleAgent: event.assignedAgentId,
      moduleAgentContractVersion: event.moduleAgentContractVersion
    }
  };
}

async function publishCase(body, authorization) {
  const context = body.context || {};
  const signalId = String(context.intentKey || context.correlationId || `fusion-${Date.now()}`);
  const result = await request('/api/platform-overview/intake', authorization, {
    method: 'POST',
    body: JSON.stringify({
      signalId,
      signalType: body.category || 'planning_exception',
      severity: severityFor(body.riskLevel),
      confidenceScore: typeof body.confidenceScore === 'number' ? body.confidenceScore : null,
      description: body.message || body.title || 'Fusion planning exception',
      businessDomains: ['production', 'inventory', 'fulfillment'],
      tags: ['fusion', body.category || 'planning_exception'],
      correlationId: context.correlationId || signalId,
      recommendedAction: { targetModule: 'fusion', actionType: 'review_exception', description: body.message || '' },
      affectedEntities: context,
      metrics: { requestedQuantity: context.requestedQuantity || null, shortages: context.shortages || [] },
      payload: { title: body.title, category: body.category, reviewLane: body.reviewLane, context }
    })
  });
  return toFusionCase(result.event);
}

async function listCases(authorization) {
  const result = await request('/api/platform-overview/module-decisions', authorization);
  return (result.decisions || []).map((item) => toFusionCase(item.event));
}

module.exports = { listCases, publishCase, severityFor, toFusionCase };
