const http = require('http');
const url = require('url');
const shared = require('../../packages/shared');
const Inventory = require('../../services/repo/inventory');
const Scheduler = require('../../services/scheduler');
const BomRepo = require('../../services/repo/bom');
const DB = require('../../services/db');

const port = process.env.PORT || 3001;

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);

  if (parsed.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', service: 'fusion-prp-api' }));
    return;
  }

  // Planning summary
  if (parsed.pathname === '/api/planning/summary' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      summary: 'Planning module scaffold ready',
      modules: ['inventory', 'procurement', 'production', 'governance']
    }));
    return;
  }

  // Agent intent (stub)
  if (parsed.pathname === '/api/agent/intent' && req.method === 'POST') {
    const payload = await parseBody(req).catch(() => ({}));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      accepted: true,
      intent: 'Governance-aware planning request received',
      payload,
      nextSteps: ['review demand', 'check inventory', 'prepare recommendation']
    }));
    return;
  }

  // Inventory endpoints
  if (parsed.pathname === '/api/inventory' && req.method === 'GET') {
    const items = await Inventory.listAll();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ items }));
    return;
  }

  if (parsed.pathname === '/api/inventory/receive' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const item = await Inventory.addInventory(body);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ received: item }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid body', details: String(err) }));
    }
    return;
  }

  // BOM lookup (sample)
  if (parsed.pathname.startsWith('/api/bom') && req.method === 'GET') {
    const parts = parsed.pathname.split('/');
    const productId = parts[3];
    if (!productId) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'productId required' }));
      return;
    }
    const bom = await BomRepo.getBom(productId);
    if (!bom) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'bom not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(bom));
    return;
  }

  // Create BOM
  if (parsed.pathname === '/api/bom' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      if (!body.productId || !Array.isArray(body.components)) throw new Error('productId and components required');
      const bom = await BomRepo.createBom(body.productId, body.components);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(bom));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid bom', details: String(err) }));
    }
    return;
  }

  // Scheduling endpoint
  if (parsed.pathname === '/api/schedule' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const plan = await Scheduler.plan(body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ plan }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'scheduling error', details: String(err) }));
    }
    return;
  }

  // Create work order
  if (parsed.pathname === '/api/workorder' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      if (!body.productId || !body.quantity) throw new Error('productId and quantity required');
      const wo = await require('../../services/repo/workorders').createWorkOrder(body.productId, body.quantity, body.dueDate);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(wo));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid workorder', details: String(err) }));
    }
    return;
  }

  // Execute work order (consume inventory and adjust reservations)
  const workOrderExecMatch = parsed.pathname.match(/^\/api\/workorder\/([^\/]+)\/execute\/?$/);
  if (workOrderExecMatch && req.method === 'POST') {
    try {
      const id = workOrderExecMatch[1];
      const workorders = require('../../services/repo/workorders');
      const wo = await workorders.getWorkOrder(id);
      if (!wo) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'workorder not found' }));
        return;
      }

      // perform consumption
      const bom = await BomRepo.getBom(wo.productId);
      if (!bom) throw new Error('BOM missing for product');
      const InventoryRepo = require('../../services/repo/inventory');
      const Reservations = require('../../services/repo/reservations');

      const consumption = [];
      for (const comp of bom.components) {
        const requiredQty = comp.quantity * wo.quantity;
        const reservedRows = await Reservations.listReservationsForProduct(comp.sku, wo.productId);
        let remainingToConsume = requiredQty;
        let consumed = 0;

        for (const reservation of reservedRows) {
          if (remainingToConsume <= 0 || !reservation.inventoryId) break;
          const takeFromReceipt = Math.min(remainingToConsume, reservation.quantity);
          const consumedFromReceipt = await InventoryRepo.consumeInventory(comp.sku, takeFromReceipt, [reservation.inventoryId]);
          await Reservations.consumeReserved(comp.sku, wo.productId, consumedFromReceipt, reservation.inventoryId);
          remainingToConsume -= consumedFromReceipt;
          consumed += consumedFromReceipt;
        }

        if (remainingToConsume > 0) {
          const fallbackConsumed = await InventoryRepo.consumeInventory(comp.sku, remainingToConsume);
          await Reservations.consumeReserved(comp.sku, wo.productId, fallbackConsumed);
          consumed += fallbackConsumed;
        }

        consumption.push({ sku: comp.sku, required: requiredQty, consumed });
      }

      await workorders.setStatus(id, 'executed');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ id, consumption }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'execution failed', details: String(err) }));
    }
    return;
  }

  // Reservations management
  if (parsed.pathname === '/api/reservations' && req.method === 'GET') {
    const Reservations = require('../../services/repo/reservations');
    const list = await Reservations.listReservations();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ reservations: list }));
    return;
  }

  if (parsed.pathname === '/api/reservations/expire' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const Reservations = require('../../services/repo/reservations');
      const expired = await Reservations.expireReservations(body.olderThanMs);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ expired }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'expire error', details: String(err) }));
    }
    return;
  }

  const releaseMatch = parsed.pathname.match(/^\/api\/reservations\/([^\/]+)\/?$/);
  if (releaseMatch && req.method === 'DELETE') {
    try {
      const id = releaseMatch[1];
      const Reservations = require('../../services/repo/reservations');
      await Reservations.releaseReservation(id);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ released: id }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'release error', details: String(err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(port, () => {
  console.log(`API server listening on http://localhost:${port}`);
});
