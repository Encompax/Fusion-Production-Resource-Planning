const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalize, outputText } = require('../apps/api/module-agent');

test('Fusion extracts structured output from the raw Responses API payload', () => {
  const text = '{"response":"Review constraints","evidence":[],"suggestedPrompts":[],"actionDraft":null}';
  assert.equal(outputText({ output: [{ content: [{ type: 'output_text', text }] }] }), text);
});

test('distribution mode rejects manufacturing work-order drafts', () => {
  const result = normalize({ response:'Review work order.', evidence:[], suggestedPrompts:[], actionDraft:{actionType:'REVIEW_WORK_ORDER',targetId:'wo-1',rationale:'Check materials.'}, provider:'OPENAI', model:'gpt-5.6-terra' }, { operatingModel:'distribution' });
  assert.equal(result.actionDraft, null);
});

test('manufacturing work-order drafts remain human controlled', () => {
  const result = normalize({ response:'Review work order.', evidence:[], suggestedPrompts:[], actionDraft:{actionType:'REVIEW_WORK_ORDER',targetId:'wo-1',rationale:'Check materials.'}, provider:'OPENAI', model:'gpt-5.6-terra' }, { operatingModel:'manufacturing' });
  assert.equal(result.actionDraft.requiredDisposition, 'HUMAN_APPROVAL_REQUIRED');
});

test('workflow shell exposes model-aware operational navigation', () => {
  const html = fs.readFileSync(path.join(__dirname, '../apps/web/public/workflow.html'), 'utf8');
  assert.match(html, /data-target-view="receiving"/);
  assert.match(html, /data-target-view="production" data-model-only="manufacturing"/);
  assert.match(html, /data-target-view="assistant"/);
});
