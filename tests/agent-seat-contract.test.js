const test = require('node:test');
const assert = require('node:assert/strict');

const shared = require('../packages/shared');

test('shared module agent seat contract builds a workspace-aware Fusion seat', () => {
  const seat = shared.buildWorkspaceAgentSeat('fusion', {
    workspaceKey: 'org-alpha',
    organizationName: 'Org Alpha',
    ownerUid: 'user-1',
    receiptCount: 4,
    skuCount: 2,
    reservationCount: 3,
    openWorkOrderCount: 1,
    demandSignalCount: 2,
    pendingGovernanceCount: 1,
    shortageRiskCount: 1
  });

  assert.equal(seat.moduleKey, 'fusion');
  assert.equal(seat.seatId, 'fusion-planner-seat');
  assert.equal(seat.modelVersion, 'Fusion-v01');
  assert.equal(seat.workspaceKey, 'org-alpha');
  assert.equal(seat.organizationName, 'Org Alpha');
  assert.equal(seat.governanceState, 'pending_review');
  assert.equal(seat.executionMode, 'advisory_only');
  assert.ok(Array.isArray(seat.recommendedActions));
  assert.equal(seat.snapshot.pendingGovernanceCount, 1);
});

test('shared module agent seat contract includes an Iris template for the next rollout pass', () => {
  const seat = shared.createModuleAgentSeat('iris');

  assert.equal(seat.moduleKey, 'iris');
  assert.equal(seat.seatId, 'iris-finance-seat');
  assert.equal(seat.modelVersion, 'Iris-v01');
  assert.equal(seat.reviewLane, 'Finance Review Desk');
});
