const test = require('node:test');
const assert = require('node:assert/strict');
const { severityFor, toFusionCase } = require('../services/agent/encompaxGovernanceGateway');

test('governance risk maps to the canonical severity contract', () => {
  assert.equal(severityFor('critical'), 'CRITICAL');
  assert.equal(severityFor('unexpected'), 'MEDIUM');
});

test('central governance events project into a read-only Fusion case', () => {
  const projected = toFusionCase({
    id: 'platform-1',
    orgScope: 'example-org',
    signalType: 'shortage_exception',
    severity: 'HIGH',
    status: 'QUEUED_FOR_PLATFORM_REVIEW',
    routeTo: 'governance_council',
    requiredApprovals: ['SENTINEL', 'MERIDIAN'],
    decisions: [],
    assignedAgentId: 'fusion_support_v1',
    moduleAgentContractVersion: '1.0',
    payload: { title: 'Material shortage', context: { productId: 'FG-1' } }
  });
  assert.equal(projected.status, 'pending_review');
  assert.equal(projected.context.workspaceKey, 'example-org');
  assert.deepEqual(projected.governance.requiredApprovals, ['SENTINEL', 'MERIDIAN']);
  assert.equal(projected.governance.assignedModuleAgent, 'fusion_support_v1');
});
