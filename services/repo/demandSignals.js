const { run, all, get } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function saveDemandSignal(signal) {
  const id = signal.id || uuidv4();
  const record = {
    id,
    workspaceKey: signal.workspaceKey || 'default',
    organizationName: signal.organizationName || 'Unknown organization',
    ownerUid: signal.ownerUid || null,
    sourceModule: signal.sourceModule || 'marengo',
    productId: signal.productId,
    recommendedQty: Number(signal.recommendedQty || 0),
    demandWindow: signal.demandWindow || null,
    confidence: Number(signal.confidence || 0),
    pressureLabel: signal.pressureLabel || 'watch',
    summary: signal.summary || '',
    updatedAt: signal.updatedAt || new Date().toISOString()
  };

  await run(
    `INSERT OR REPLACE INTO demand_signals
      (id, workspaceKey, organizationName, ownerUid, sourceModule, productId, recommendedQty, demandWindow, confidence, pressureLabel, summary, updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      record.id,
      record.workspaceKey,
      record.organizationName,
      record.ownerUid,
      record.sourceModule,
      record.productId,
      record.recommendedQty,
      record.demandWindow,
      record.confidence,
      record.pressureLabel,
      record.summary,
      record.updatedAt
    ]
  );

  return record;
}

async function listDemandSignals(workspaceKey = null) {
  if (workspaceKey) {
    return all('SELECT * FROM demand_signals WHERE workspaceKey = ? ORDER BY updatedAt DESC', [workspaceKey]);
  }
  return all('SELECT * FROM demand_signals ORDER BY updatedAt DESC', []);
}

async function getLatestDemandSignal(productId, workspaceKey = null) {
  if (workspaceKey) {
    return get(
      'SELECT * FROM demand_signals WHERE productId = ? AND workspaceKey = ? ORDER BY updatedAt DESC LIMIT 1',
      [productId, workspaceKey]
    );
  }
  return get('SELECT * FROM demand_signals WHERE productId = ? ORDER BY updatedAt DESC LIMIT 1', [productId]);
}

module.exports = {
  saveDemandSignal,
  listDemandSignals,
  getLatestDemandSignal
};
