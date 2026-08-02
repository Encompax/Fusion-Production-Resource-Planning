const { run, get, all } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createWorkOrder(productId, quantity, dueDate, scope = {}) {
  const id = uuidv4();
  const status = 'created';
  await run(
    'INSERT INTO work_orders (id, productId, quantity, dueDate, status, workspaceKey, organizationName, ownerUid) VALUES (?,?,?,?,?,?,?,?)',
    [id, productId, quantity, dueDate || null, status, scope.workspaceKey || 'legacy-default', scope.organizationName || null, scope.ownerUid || null]
  );
  return { id, productId, quantity, dueDate, status, ...scope };
}

async function getWorkOrder(id, workspaceKey = null) {
  if (workspaceKey) return get('SELECT * FROM work_orders WHERE id = ? AND workspaceKey = ?', [id, workspaceKey]);
  return get('SELECT * FROM work_orders WHERE id = ?', [id]);
}

async function setStatus(id, status, workspaceKey = null) {
  if (workspaceKey) return run('UPDATE work_orders SET status = ? WHERE id = ? AND workspaceKey = ?', [status, id, workspaceKey]);
  return run('UPDATE work_orders SET status = ? WHERE id = ?', [status, id]);
}

async function listWorkOrders(workspaceKey = null) {
  if (workspaceKey) {
    return all('SELECT * FROM work_orders WHERE workspaceKey = ? ORDER BY COALESCE(dueDate, "") ASC, id DESC', [workspaceKey]);
  }
  return all('SELECT * FROM work_orders ORDER BY COALESCE(dueDate, "") ASC, id DESC');
}

module.exports = { createWorkOrder, getWorkOrder, setStatus, listWorkOrders };
