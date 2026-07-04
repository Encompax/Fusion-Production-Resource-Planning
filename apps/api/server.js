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
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ items: Inventory.list() }));
    return;
  }

  if (parsed.pathname === '/api/inventory/receive' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const item = Inventory.receive(body);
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
      const plan = Scheduler.plan(body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ plan }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'scheduling error', details: String(err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(port, () => {
  console.log(`API server listening on http://localhost:${port}`);
});
