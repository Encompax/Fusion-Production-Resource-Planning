const { run, get, all } = require('../db');
const { v4: uuidv4 } = require('uuid');

async function createWorkOrder(productId, quantity, dueDate) {
  const id = uuidv4();
  const status = 'created';
  await run('INSERT INTO work_orders (id, productId, quantity, dueDate, status) VALUES (?,?,?,?,?)', [id, productId, quantity, dueDate || null, status]);
  return { id, productId, quantity, dueDate, status };
}

async function getWorkOrder(id) {
  return get('SELECT * FROM work_orders WHERE id = ?', [id]);
}

async function setStatus(id, status) {
  await run('UPDATE work_orders SET status = ? WHERE id = ?', [status, id]);
}

module.exports = { createWorkOrder, getWorkOrder, setStatus };
