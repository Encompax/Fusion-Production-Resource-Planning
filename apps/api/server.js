const http = require('http');
const url = require('url');
const shared = require('../../packages/shared');
const Inventory = require('../../services/repo/inventory');
const Scheduler = require('../../services/scheduler');
const BomRepo = require('../../services/repo/bom');
const DB = require('../../services/db');
const {
  AuthenticationError,
  AuthorizationError,
  authenticateRequest,
  buildWorkspaceScope,
  createLaunchCode,
  redeemLaunchCode
} = require('./encompax-auth');
const { getProviderStatus, dispatchReview } = require('../../services/agent/providerAdapter');
const ReservationsRepo = require('../../services/repo/reservations');
const WorkOrdersRepo = require('../../services/repo/workorders');
const DemandSignalsRepo = require('../../services/repo/demandSignals');
const WarehouseRepo = require('../../services/repo/warehouse');
const FulfillmentRepo = require('../../services/repo/fulfillment');
const EncompaxGovernance = require('../../services/agent/encompaxGovernanceGateway');
const { answerOperator } = require('./module-agent');

const port = process.env.PORT || 3001;

async function getAgentSeatSnapshot(scope = {}, moduleKey = 'fusion', authorization = '') {
  const [inventoryReceipts, inventorySummary, reservations, workOrders, demandSignals, governanceCases] = await Promise.all([
    Inventory.listAll(scope.workspaceKey),
    Inventory.summarizeBySku(scope.workspaceKey),
    ReservationsRepo.listReservations(null, scope.workspaceKey),
    WorkOrdersRepo.listWorkOrders(scope.workspaceKey),
    DemandSignalsRepo.listDemandSignals(scope.workspaceKey),
    EncompaxGovernance.listCases(authorization).catch(() => [])
  ]);

  const pendingGovernanceCount = governanceCases.filter((item) => item.status === 'pending_review').length;
  const openWorkOrderCount = workOrders.filter((item) => item.status !== 'executed').length;

  return shared.buildWorkspaceAgentSeat(moduleKey, {
    workspaceKey: scope.workspaceKey,
    organizationName: scope.organizationName,
    ownerUid: scope.ownerUid,
    receiptCount: inventoryReceipts.length,
    skuCount: inventorySummary.length,
    reservationCount: reservations.length,
    openWorkOrderCount,
    demandSignalCount: demandSignals.length,
    pendingGovernanceCount,
    shortageRiskCount: reservations.filter((item) => Number(item.quantity || 0) > 0).length,
    lastSnapshotAt: new Date().toISOString()
  });
}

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

  res.setHeader('Access-Control-Allow-Origin', ['https://www.encompax.com', 'https://encompax.com', 'https://fusion.encompax.io'].includes(req.headers.origin) ? req.headers.origin : 'https://www.encompax.com');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (parsed.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', service: 'fusion-prp-api' }));
    return;
  }

  if (parsed.pathname === '/api/auth/encompax/redeem' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const customToken = await redeemLaunchCode(String(body.code || ''));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ customToken }));
    } catch (error) {
      const status = error instanceof AuthorizationError ? 403 : 401;
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: error.message }));
    }
    return;
  }

  let authContext;
  try {
    authContext = await authenticateRequest(req);
  } catch (error) {
    const status = error instanceof AuthorizationError ? 403 : 401;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: error.message || 'Authentication failed.' }));
    return;
  }
  const scope = buildWorkspaceScope(authContext);

  if (parsed.pathname === '/api/auth/encompax/launch' && req.method === 'POST') {
    try {
      const code = await createLaunchCode(authContext);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code, expiresIn: 60 }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Fusion launch authorization could not be created.' }));
    }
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

  if (parsed.pathname === '/api/dashboard/overview' && req.method === 'GET') {
    const [inventoryReceipts, inventorySummary, reservations, workOrders, boms, demandSignals, locations, receivingKeys] = await Promise.all([
      Inventory.listAll(scope.workspaceKey),
      Inventory.summarizeBySku(scope.workspaceKey),
      ReservationsRepo.listReservations(null, scope.workspaceKey),
      WorkOrdersRepo.listWorkOrders(scope.workspaceKey),
      BomRepo.listBoms(scope.workspaceKey),
      DemandSignalsRepo.listDemandSignals(scope.workspaceKey),
      WarehouseRepo.listLocations(scope.workspaceKey),
      WarehouseRepo.listTemporaryReceivingKeys(scope.workspaceKey)
    ]);

    const totalUnits = inventorySummary.reduce((sum, item) => sum + Number(item.totalQuantity || 0), 0);
    const openWorkOrders = workOrders.filter((item) => item.status !== 'executed');
    const shortageRisk = reservations.filter((item) => Number(item.quantity || 0) > 0).length;

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      metrics: {
        receiptCount: inventoryReceipts.length,
        skuCount: inventorySummary.length,
        totalUnits,
        reservationCount: reservations.length,
        workOrderCount: workOrders.length,
        openWorkOrderCount: openWorkOrders.length,
        bomCount: boms.length,
        shortageRiskCount: shortageRisk,
        demandSignalCount: demandSignals.length
        , locationCount: locations.length
        , openReceivingKeyCount: receivingKeys.filter((item) => item.status === 'open').length
      },
      recent: {
        inventory: inventoryReceipts.slice(0, 6),
        reservations: reservations.slice(0, 6),
        workOrders: workOrders.slice(0, 6),
        boms: boms.slice(0, 6),
        demandSignals: demandSignals.slice(0, 6),
        locations: locations.slice(0, 12),
        receivingKeys: receivingKeys.slice(0, 12)
      },
      inventorySummary
    }));
    return;
  }

  // Governed Fusion assistant
  if (parsed.pathname === '/api/agent/seat' && req.method === 'GET') {
    const seat = await getAgentSeatSnapshot(scope, 'fusion', req.headers.authorization);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ seat }));
    return;
  }

  if (parsed.pathname === '/api/agent/intent' && req.method === 'POST') {
    const payload = await parseBody(req).catch(() => ({}));
    const moduleKey = 'fusion';
    const [seat, inventory, reservations, workOrders, demandSignals, receivingKeys, fulfillmentOrders] = await Promise.all([
      getAgentSeatSnapshot(scope, moduleKey, req.headers.authorization), Inventory.summarizeBySku(scope.workspaceKey),
      ReservationsRepo.listReservations(null, scope.workspaceKey), WorkOrdersRepo.listWorkOrders(scope.workspaceKey),
      DemandSignalsRepo.listDemandSignals(scope.workspaceKey), WarehouseRepo.listTemporaryReceivingKeys(scope.workspaceKey),
      FulfillmentRepo.listFulfillmentOrders(scope.workspaceKey)
    ]);
    const context = { orgScope:scope.workspaceKey, organizationName:scope.organizationName, operatingModel:scope.operatingModel,
      activeView:String(payload.activeView||'overview'), selectedRecord:payload.context?.productId?{type:'product',id:String(payload.context.productId)}:null,
      metrics:{inventorySkuCount:inventory.length,reservationCount:reservations.length,openWorkOrderCount:workOrders.filter(x=>x.status!=='executed').length,demandSignalCount:demandSignals.length,openReceivingKeyCount:receivingKeys.filter(x=>x.status==='open').length,openFulfillmentCount:fulfillmentOrders.filter(x=>!['completed','released'].includes(x.status)).length},
      inventory:inventory.slice(0,25),reservations:reservations.slice(0,25),workOrders:scope.operatingModel==='manufacturing'?workOrders.slice(0,25):[],demandSignals:demandSignals.slice(0,25),receivingKeys:receivingKeys.slice(0,25),fulfillmentOrders:fulfillmentOrders.slice(0,25),humanApprovalRequired:true };
    const result = await answerOperator({message:payload.message,context,uid:authContext.uid});
    seat.modelVersion=result.model||'Manual fallback';
    const agentMessage = {
      role: 'agent',
      seatId: seat.seatId,
      seatLabel: seat.seatLabel,
      modelVersion: seat.modelVersion,
      summary: result.response,
      nextSteps: result.suggestedPrompts,
      evidence: result.evidence,
      governanceState: result.governanceStatus
    };

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      accepted: true,
      intent: 'Governance-aware planning request received',
      seat,
      agentMessage,
      governanceCase: null,
      providerReview: result,
      providerStatus: {provider:result.provider,model:result.model,mode:result.provider==='OPENAI'?'live':'fallback'},
      actionDraft: result.actionDraft,
      nextSteps: result.suggestedPrompts
    }));
    return;
  }

  if (parsed.pathname === '/api/governance/cases' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const caseData = await EncompaxGovernance.publishCase(
        { ...body, context: { ...(body.context || {}), ...scope, moduleKey: 'fusion' } },
        req.headers.authorization
      );
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ case: caseData }));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Encompax governance intake unavailable', details: String(err) }));
    }
    return;
  }

  const governanceCaseMatch = parsed.pathname.match(/^\/api\/governance\/cases\/([^\/]+)\/review$/);
  if (governanceCaseMatch && req.method === 'POST') {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Council decisions must be completed in the Encompax governance workspace.' }));
    return;
  }

  const governanceCaseGetMatch = parsed.pathname.match(/^\/api\/governance\/cases\/([^\/]+)$/);
  if (governanceCaseGetMatch && req.method === 'GET') {
    const caseData = (await EncompaxGovernance.listCases(req.headers.authorization))
      .find((item) => item.id === governanceCaseGetMatch[1]);
    if (!caseData) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'governance case not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ case: caseData }));
    return;
  }

  // Inventory endpoints
  if (parsed.pathname === '/api/inventory' && req.method === 'GET') {
    const items = await Inventory.listAll(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ items }));
    return;
  }

  if (parsed.pathname === '/api/governance/cases' && req.method === 'GET') {
    const ids = (parsed.query.ids ? String(parsed.query.ids) : '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (!ids.length) {
      try {
        const cases = await EncompaxGovernance.listCases(req.headers.authorization);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ cases }));
      } catch (error) {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Encompax governance decision feed unavailable', details: String(error) }));
      }
      return;
    }
    const allCases = await EncompaxGovernance.listCases(req.headers.authorization);
    const cases = allCases.filter((item) => ids.includes(item.id));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ cases }));
    return;
  }

  if (parsed.pathname === '/api/inventory/summary' && req.method === 'GET') {
    const items = await Inventory.summarizeBySku(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ items }));
    return;
  }

  if (parsed.pathname === '/api/warehouse/locations' && req.method === 'GET') {
    const locations = await WarehouseRepo.listLocations(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ locations }));
    return;
  }

  if (parsed.pathname === '/api/warehouse/locations' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const location = await WarehouseRepo.createLocation(body, scope);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ location }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid location', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/warehouse/trks' && req.method === 'GET') {
    const receivingKeys = await WarehouseRepo.listTemporaryReceivingKeys(scope.workspaceKey, parsed.query.status || null);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ receivingKeys }));
    return;
  }

  if (parsed.pathname === '/api/warehouse/trks' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const receivingKey = await WarehouseRepo.createTemporaryReceivingKey(body, scope);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ receivingKey }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid temporary receiving key', details: String(err) }));
    }
    return;
  }

  const trkPutAwayMatch = parsed.pathname.match(/^\/api\/warehouse\/trks\/([^\/]+)\/put-away$/);
  if (trkPutAwayMatch && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const receivingKey = await WarehouseRepo.putAwayTemporaryReceivingKey(
        decodeURIComponent(trkPutAwayMatch[1]), body, scope
      );
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ receivingKey }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'TRK put-away failed', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/warehouse/movements' && req.method === 'GET') {
    const movements = await WarehouseRepo.listMovements(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ movements }));
    return;
  }

  if (parsed.pathname === '/api/warehouse/inventory-adjustments' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const inventory = await WarehouseRepo.adjustInventory(body, scope);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ inventory }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'inventory adjustment failed', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/fulfillment/products' && req.method === 'GET') {
    const products = await FulfillmentRepo.listProducts(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ products }));
    return;
  }

  if (parsed.pathname === '/api/fulfillment/products' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const products = await FulfillmentRepo.upsertProducts(body.products, scope);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ products }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid product data', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/fulfillment/orders' && req.method === 'GET') {
    const orders = await FulfillmentRepo.listFulfillmentOrders(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ orders }));
    return;
  }

  if (parsed.pathname === '/api/fulfillment/orders' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const order = await FulfillmentRepo.createFulfillmentOrder(body, scope);
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ order }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'fulfillment order failed', details: String(err) }));
    }
    return;
  }

  const pickCompleteMatch = parsed.pathname.match(/^\/api\/fulfillment\/orders\/([^\/]+)\/complete-picking$/);
  if (pickCompleteMatch && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const order = await FulfillmentRepo.completePicking(pickCompleteMatch[1], scope);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ order }));
    } catch (err) {
      res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'pick completion blocked', details: String(err) }));
    }
    return;
  }

  const hvVerifyMatch = parsed.pathname.match(/^\/api\/fulfillment\/orders\/([^\/]+)\/verify-high-value$/);
  if (hvVerifyMatch && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const order = await FulfillmentRepo.verifyHighValue(hvVerifyMatch[1], body, scope);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ order }));
    } catch (err) {
      res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'HV verification blocked', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/fulfillment/audit' && req.method === 'GET') {
    const audit = await FulfillmentRepo.listAudit(scope.workspaceKey, parsed.query.orderId || null);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ audit }));
    return;
  }

  if (parsed.pathname === '/api/inventory/receive' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const item = await Inventory.addInventory({ ...body, ...scope });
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
    if (parsed.pathname === '/api/bom') {
      const boms = await BomRepo.listBoms(scope.workspaceKey);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ boms }));
      return;
    }
    const parts = parsed.pathname.split('/');
    const productId = parts[3];
    if (!productId) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'productId required' }));
      return;
    }
    const bom = await BomRepo.getBom(productId, scope.workspaceKey);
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
      const bom = await BomRepo.createBom(body.productId, body.components, scope);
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
      const plan = await Scheduler.plan({ ...body, ...scope, operatingModel: scope.operatingModel });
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
      const wo = await require('../../services/repo/workorders').createWorkOrder(
        body.productId,
        body.quantity,
        body.dueDate,
        scope
      );
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(wo));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid workorder', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/cross-module/forecast' && req.method === 'GET') {
    const workspaceKey = scope.workspaceKey;
    const signals = await DemandSignalsRepo.listDemandSignals(workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ signals }));
    return;
  }

  if (parsed.pathname === '/api/cross-module/forecast' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      if (!body.productId) {
        throw new Error('productId required');
      }
      const signal = await DemandSignalsRepo.saveDemandSignal({ ...body, ...scope });
      res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ signal }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'invalid demand signal', details: String(err) }));
    }
    return;
  }

  if (parsed.pathname === '/api/workorder' && req.method === 'GET') {
    const workOrders = await WorkOrdersRepo.listWorkOrders(scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ workOrders }));
    return;
  }

  const workOrderStatusMatch = parsed.pathname.match(/^\/api\/workorder\/([^\/]+)\/status\/?$/);
  if (workOrderStatusMatch && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      if (!body.status) {
        throw new Error('status required');
      }
      await WorkOrdersRepo.setStatus(workOrderStatusMatch[1], body.status, scope.workspaceKey);
      const workOrder = await WorkOrdersRepo.getWorkOrder(workOrderStatusMatch[1], scope.workspaceKey);
      if (!workOrder) throw new Error('workorder not found');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ workOrder }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'status update failed', details: String(err) }));
    }
    return;
  }

  // Execute work order (consume inventory and adjust reservations)
  const workOrderExecMatch = parsed.pathname.match(/^\/api\/workorder\/([^\/]+)\/execute\/?$/);
  if (workOrderExecMatch && req.method === 'POST') {
    try {
      const id = workOrderExecMatch[1];
      const workorders = WorkOrdersRepo;
      const wo = await workorders.getWorkOrder(id, scope.workspaceKey);
      if (!wo) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'workorder not found' }));
        return;
      }

      // perform consumption
      const bom = await BomRepo.getBom(wo.productId, wo.workspaceKey || null);
      if (!bom) throw new Error('BOM missing for product');
      const InventoryRepo = require('../../services/repo/inventory');
      const Reservations = ReservationsRepo;

      const consumption = [];
      for (const comp of bom.components) {
        const requiredQty = comp.quantity * wo.quantity;
        const reservedRows = await Reservations.listReservationsForProduct(comp.sku, wo.productId, wo.workspaceKey || null);
        let remainingToConsume = requiredQty;
        let consumed = 0;

        for (const reservation of reservedRows) {
          if (remainingToConsume <= 0 || !reservation.inventoryId) break;
          const takeFromReceipt = Math.min(remainingToConsume, reservation.quantity);
          const consumedFromReceipt = await InventoryRepo.consumeInventory(comp.sku, takeFromReceipt, [reservation.inventoryId], wo.workspaceKey || null);
          await Reservations.consumeReserved(comp.sku, wo.productId, consumedFromReceipt, reservation.inventoryId, wo.workspaceKey || null);
          remainingToConsume -= consumedFromReceipt;
          consumed += consumedFromReceipt;
        }

        if (remainingToConsume > 0) {
          const fallbackConsumed = await InventoryRepo.consumeInventory(comp.sku, remainingToConsume, [], wo.workspaceKey || null);
          await Reservations.consumeReserved(comp.sku, wo.productId, fallbackConsumed, null, wo.workspaceKey || null);
          consumed += fallbackConsumed;
        }

        consumption.push({ sku: comp.sku, required: requiredQty, consumed });
      }

      await workorders.setStatus(id, 'executed', scope.workspaceKey);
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
    const list = await ReservationsRepo.listReservations(null, scope.workspaceKey);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ reservations: list }));
    return;
  }

  if (parsed.pathname === '/api/reservations/expire' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const expired = await ReservationsRepo.expireReservations(body.olderThanMs, scope.workspaceKey);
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
      await ReservationsRepo.releaseReservation(id, scope.workspaceKey);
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

DB.init()
  .then(() => {
    server.listen(port, () => {
      console.log(`API server listening on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize Fusion database', error);
    process.exit(1);
  });
