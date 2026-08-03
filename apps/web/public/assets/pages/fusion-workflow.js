import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDUcr7o-M_4kTyO_wurwzSvASFHvoC-Kc8",
  authDomain: "encompax-prod.firebaseapp.com",
  projectId: "encompax-prod",
  storageBucket: "encompax-prod.firebasestorage.app",
  messagingSenderId: "111381214769",
  appId: "1:111381214769:web:9a4ff0102d924c3c77c710",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const shellSearch = document.getElementById('shellSearch');
const refreshDeskButton = document.getElementById('refreshDeskButton');
const userGreeting = document.getElementById('userGreeting');
const connectivityLabel = document.getElementById('connectivityLabel');
const apiBaseLabel = document.getElementById('apiBaseLabel');
const fusionViewNav = document.getElementById('fusionViewNav');
const operatingModelLabel = document.getElementById('operatingModelLabel');

const metricReceiptCount = document.getElementById('metricReceiptCount');
const metricSkuCount = document.getElementById('metricSkuCount');
const metricReservationCount = document.getElementById('metricReservationCount');
const metricOpenWorkOrderCount = document.getElementById('metricOpenWorkOrderCount');
const metricDemandSignalCount = document.getElementById('metricDemandSignalCount');
const metricReceiptNote = document.getElementById('metricReceiptNote');
const metricSkuNote = document.getElementById('metricSkuNote');
const metricReservationNote = document.getElementById('metricReservationNote');
const metricWorkOrderNote = document.getElementById('metricWorkOrderNote');
const metricDemandSignalNote = document.getElementById('metricDemandSignalNote');

const inventoryTable = document.getElementById('inventoryTable');
const reservationTable = document.getElementById('reservationTable');
const workOrderTable = document.getElementById('workOrderTable');
const bomTable = document.getElementById('bomTable');
const governanceTable = document.getElementById('governanceTable');
const forecastTable = document.getElementById('forecastTable');
const planningResult = document.getElementById('planningResult');

const receiveForm = document.getElementById('receiveForm');
const bomForm = document.getElementById('bomForm');
const planForm = document.getElementById('planForm');
const forecastForm = document.getElementById('forecastForm');
const workOrderForm = document.getElementById('workOrderForm');
const forecastWorkspaceKeyInput = document.getElementById('forecastWorkspaceKey');
const forecastOrganizationInput = document.getElementById('forecastOrganizationName');
const agentSeatPill = document.getElementById('agentSeatPill');
const agentSeatSummary = document.getElementById('agentSeatSummary');
const agentIntentForm = document.getElementById('agentIntentForm');
const agentTranscript = document.getElementById('agentTranscript');
const locationForm = document.getElementById('locationForm');
const trkForm = document.getElementById('trkForm');
const putAwayForm = document.getElementById('putAwayForm');
const inventoryAdjustmentForm = document.getElementById('inventoryAdjustmentForm');
const locationTable = document.getElementById('locationTable');
const trkTable = document.getElementById('trkTable');
const movementTable = document.getElementById('movementTable');
const warehouseLocationCodes = document.getElementById('warehouseLocationCodes');
const openTrkCount = document.getElementById('openTrkCount');
const trkLabel = document.getElementById('trkLabel');
const trkLabelCode = document.getElementById('trkLabelCode');
const trkLabelProduct = document.getElementById('trkLabelProduct');
const trkLabelQuantity = document.getElementById('trkLabelQuantity');
const printTrkButton = document.getElementById('printTrkButton');
const productImportForm = document.getElementById('productImportForm');
const fulfillmentOrderForm = document.getElementById('fulfillmentOrderForm');
const productTable = document.getElementById('productTable');
const fulfillmentOrderTable = document.getElementById('fulfillmentOrderTable');
const hvOrderCount = document.getElementById('hvOrderCount');

const params = new URLSearchParams(window.location.search);

const state = {
  user: null,
  profile: null,
  agentSeat: null,
  transcript: [],
  activeView: 'overview',
  identity: {
    signedIn: false,
    workspaceKey: params.get('workspaceKey') || 'guest-workspace',
    organizationName: params.get('organization') || 'Independent workspace',
    ownerUid: null,
    firstName: params.get('name') || 'operator'
  }
};

let lastPlanRequest = null;
let lastPlanResponse = null;

function resolveApiBase() {
  const fromQuery = params.get('apiBase');
  if (fromQuery) return fromQuery.replace(/\/$/, '');
  return '';
}

const apiBase = resolveApiBase();
apiBaseLabel.textContent = apiBase || 'Local proxy /api';

function apiUrl(pathname) {
  return `${apiBase}${pathname}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(value) {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getFirstName(value) {
  return String(value || 'operator').trim().split(/\s+/)[0] || 'operator';
}

function hasMeaningfulText(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return !!normalized && normalized !== 'pending organization' && normalized !== 'independent workspace';
}

function buildIdentity(user, profile) {
  const organizationName =
    (hasMeaningfulText(profile?.organization) && profile.organization) ||
    (hasMeaningfulText(profile?.workspaceName) && profile.workspaceName) ||
    (hasMeaningfulText(params.get('organization')) && params.get('organization')) ||
    'Independent workspace';

  const workspaceKey =
    profile?.workspaceKey ||
    profile?.workspaceSlug ||
    profile?.orgSlug ||
    slugify(organizationName) ||
    user?.uid ||
    params.get('workspaceKey') ||
    'guest-workspace';

  return {
    signedIn: !!user,
    workspaceKey,
    organizationName,
    ownerUid: user?.uid || null,
    operatingModel: profile?.fusionOperatingModel || null,
    firstName: getFirstName(user?.displayName || profile?.displayName || user?.email || params.get('name') || 'operator')
  };
}

function applyIdentityToShell() {
  userGreeting.textContent = `Hello, ${state.identity.firstName}`;
  if (forecastWorkspaceKeyInput) {
    forecastWorkspaceKeyInput.value = state.identity.workspaceKey;
  }
  if (forecastOrganizationInput) {
    forecastOrganizationInput.value = state.identity.organizationName;
  }
  operatingModelLabel.textContent = `${state.identity.operatingModel || 'Unknown'} operation`;
  document.querySelectorAll('[data-model-only]').forEach((element) => {
    element.hidden = element.dataset.modelOnly !== state.identity.operatingModel;
  });
  activateView(state.activeView);
}

function activateView(requestedView) {
  const manufacturingOnly = requestedView === 'production';
  const view = manufacturingOnly && state.identity.operatingModel !== 'manufacturing' ? 'overview' : requestedView;
  state.activeView = view;
  document.querySelectorAll('.fusion-view').forEach((section) => { section.hidden = section.dataset.view !== view; });
  document.querySelectorAll('.fusion-mixed-view').forEach((section) => {
    let visible = false;
    section.querySelectorAll(':scope > [data-view]').forEach((item) => {
      const modelAllowed = !item.dataset.modelOnly || item.dataset.modelOnly === state.identity.operatingModel;
      item.hidden = item.dataset.view !== view || !modelAllowed;
      if (!item.hidden) visible = true;
    });
    section.hidden = !visible;
  });
  fusionViewNav?.querySelectorAll('[data-target-view]').forEach((button) => button.classList.toggle('active', button.dataset.targetView === view));
  const url = new URL(window.location.href); url.hash = view; history.replaceState({}, '', url);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setConnectivityState(stateLabel, details = '') {
  connectivityLabel.textContent = stateLabel;
  metricReceiptNote.textContent = details || metricReceiptNote.textContent;
}

function getToneClass(tone) {
  if (tone === 'warning') return 'warning';
  if (tone === 'error') return 'error';
  return '';
}

async function requestJson(pathname, options = {}) {
  if (!state.user) throw new Error('Sign in through the Encompax workspace to use Fusion.');
  const token = await state.user.getIdToken();
  const response = await fetch(apiUrl(pathname), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    const message = data.message || data.error || `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data;
}

function renderTable(container, headers, rows) {
  if (!rows.length) {
    container.innerHTML = '<p class="empty-state">No records yet.</p>';
    return;
  }

  const headerHtml = headers.map((header) => `<th>${escapeHtml(header.label)}</th>`).join('');
  const bodyHtml = rows
    .map((row) => {
      const cells = headers.map((header) => `<td>${header.render(row)}</td>`).join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead><tr>${headerHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
    </table>
  `;
}

function renderPlanningResult(plan) {
  const hasShortages = Array.isArray(plan.shortages) && plan.shortages.length > 0;
  const governance = plan.governanceRecommendation || null;
  const forecast = plan.forecastPosture || null;
  const shortagesHtml = hasShortages
    ? `<ul class="data-list">${plan.shortages
        .map((item) => `<li><strong>${escapeHtml(item.sku)}</strong>: missing ${escapeHtml(item.missing)} of required ${escapeHtml(item.required)}</li>`)
        .join('')}</ul>`
    : '<p class="empty-state">No shortages detected in this planning review.</p>';

  const reservedHtml = plan.reserved.length
    ? `<ul class="data-list">${plan.reserved
        .map((item) => `<li><strong>${escapeHtml(item.sku)}</strong>: reserved ${escapeHtml(item.reserved)} from receipt ${escapeHtml(item.inventoryId || 'unassigned')}</li>`)
        .join('')}</ul>`
    : '<p class="empty-state">No inventory was reserved.</p>';

  const scheduleHtml = plan.schedule.length
    ? `<ul class="mini-list">${plan.schedule
        .map((step) => `<li><strong>${escapeHtml(step.step)}</strong> ${Object.entries(step)
          .filter(([key]) => key !== 'step')
          .map(([key, value]) => `${escapeHtml(key)}: ${escapeHtml(value ?? 'n/a')}`)
          .join(' | ')}</li>`)
        .join('')}</ul>`
    : '<p class="empty-state">No schedule steps returned.</p>';

  planningResult.innerHTML = `
    <div class="status-banner ${hasShortages ? 'warning' : ''}">
      ${governance?.summary ? escapeHtml(governance.summary) : hasShortages ? 'Governed review recommended before release' : 'Planning lane is materially ready'}
    </div>
    ${forecast ? `
      <div class="result-section">
        <h3>Marengo forecast posture</h3>
        <ul class="mini-list">
          <li><strong>Source</strong> ${escapeHtml(forecast.sourceModule || 'marengo')}</li>
          <li><strong>Workspace</strong> ${escapeHtml(forecast.workspaceKey || state.identity.workspaceKey)}</li>
          <li><strong>Organization</strong> ${escapeHtml(forecast.organizationName || state.identity.organizationName)}</li>
          <li><strong>Pressure</strong> ${escapeHtml(forecast.pressureLabel || 'watch')}</li>
          <li><strong>Confidence</strong> ${escapeHtml(forecast.confidence)}</li>
          <li><strong>Recommended build</strong> ${escapeHtml(forecast.recommendedQty || 0)}</li>
          <li><strong>Window</strong> ${escapeHtml(forecast.demandWindow || 'Not provided')}</li>
          <li><strong>Summary</strong> ${escapeHtml(forecast.summary || 'No summary provided')}</li>
        </ul>
      </div>
    ` : ''}
    <div class="result-section">
      <h3>Suggested execution mode</h3>
      <p><strong>${escapeHtml(plan.suggestedMode)}</strong></p>
    </div>
    ${governance ? `
      <div class="result-section">
        <h3>Governance routing</h3>
        <ul class="mini-list">
          <li><strong>Review lane</strong> ${escapeHtml(governance.title || 'Planning review')}</li>
          <li><strong>Route</strong> ${escapeHtml(governance.route || 'operator_safe')}</li>
          <li><strong>Risk level</strong> ${escapeHtml(governance.riskLevel || 'low')}</li>
          <li><strong>Intent key</strong> ${escapeHtml(plan.intentKey || plan.request?.intentKey || 'Not generated')}</li>
        </ul>
      </div>
    ` : ''}
    <div class="result-section">
      <h3>Reserved components</h3>
      ${reservedHtml}
    </div>
    <div class="result-section">
      <h3>Shortage posture</h3>
      ${shortagesHtml}
    </div>
    <div class="result-section">
      <h3>Recommended steps</h3>
      ${scheduleHtml}
    </div>
    <div class="inline-actions">
      <button class="btn btn-primary" type="button" id="createWorkOrderFromPlan">Create work order from this plan</button>
      ${(governance && governance.route !== 'operator_safe') ? '<button class="btn btn-secondary" type="button" id="routeGovernancePlan">Route exception to governance</button>' : ''}
    </div>
  `;

  document.getElementById('createWorkOrderFromPlan').addEventListener('click', async () => {
    if (!lastPlanRequest) return;
    workOrderForm.productId.value = lastPlanRequest.productId;
    workOrderForm.quantity.value = lastPlanRequest.quantity;
    workOrderForm.dueDate.value = lastPlanRequest.dueDate || '';
    workOrderForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  const governanceButton = document.getElementById('routeGovernancePlan');
  if (governanceButton) {
    governanceButton.addEventListener('click', async () => {
      if (!lastPlanRequest || !lastPlanResponse || !governance) return;
      try {
        const governanceBody = {
          title: governance.title,
          category: 'shortage_exception',
          reviewLane: governance.route === 'council_review' ? 'Release Hold Desk' : 'Routing Review Desk',
          riskLevel: governance.riskLevel,
          route: governance.route,
          message: governance.summary,
          context: {
            createdAt: new Date().toISOString(),
            workspaceKey: state.identity.workspaceKey,
            organizationName: state.identity.organizationName,
            ownerUid: state.identity.ownerUid,
            productId: lastPlanRequest.productId,
            requestedQuantity: lastPlanRequest.quantity,
            dueDate: lastPlanRequest.dueDate || null,
            intentKey: lastPlanResponse.intentKey || lastPlanRequest.intentKey || null,
            shortages: lastPlanResponse.shortages || [],
            reserved: lastPlanResponse.reserved || [],
            forecastPosture: lastPlanResponse.forecastPosture || null
          }
        };
        await requestJson('/api/governance/cases', {
          method: 'POST',
          body: JSON.stringify(governanceBody)
        });
        await loadDashboard();
        governanceButton.textContent = 'Routed to governance';
        governanceButton.disabled = true;
      } catch (error) {
        window.alert(error.message);
      }
    });
  }
}

function renderAgentSeat(seat) {
  state.agentSeat = seat;
  agentSeatPill.textContent = seat.executionMode === 'advisory_only' ? 'Advisory only' : 'Enabled';
  agentSeatPill.className = `pill ${getToneClass(seat.postureTone)}`.trim();

  const snapshot = seat.snapshot || {};
  const actions = Array.isArray(seat.recommendedActions) ? seat.recommendedActions : [];
  const capabilities = Array.isArray(seat.capabilities) ? seat.capabilities : [];

  agentSeatSummary.innerHTML = `
    <div class="status-banner ${getToneClass(seat.postureTone)}">
      ${escapeHtml(seat.statusLabel || 'Workspace context connected')}
    </div>
    <div class="result-section">
      <h3>${escapeHtml(seat.seatLabel || 'Governed module seat')}</h3>
      <p>${escapeHtml(seat.operatorSummary || 'This governed seat is ready to support the current workspace.')}</p>
    </div>
    <div class="seat-summary-grid">
      <div class="seat-summary-item">
        <span>Model version</span>
        <strong>${escapeHtml(seat.modelVersion || 'v01')}</strong>
      </div>
      <div class="seat-summary-item">
        <span>Review lane</span>
        <strong>${escapeHtml(seat.reviewLane || 'Planning Review Desk')}</strong>
      </div>
      <div class="seat-summary-item">
        <span>Workspace</span>
        <strong>${escapeHtml(seat.workspaceKey || state.identity.workspaceKey)}</strong>
      </div>
      <div class="seat-summary-item">
        <span>Organization</span>
        <strong>${escapeHtml(seat.organizationName || state.identity.organizationName)}</strong>
      </div>
      <div class="seat-summary-item">
        <span>Open work orders</span>
        <strong>${escapeHtml(snapshot.openWorkOrderCount || 0)}</strong>
      </div>
      <div class="seat-summary-item">
        <span>Pending governance</span>
        <strong>${escapeHtml(snapshot.pendingGovernanceCount || 0)}</strong>
      </div>
    </div>
    <div class="result-section">
      <h3>Current seat capabilities</h3>
      <ul class="mini-list">${capabilities.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    </div>
    <div class="result-section">
      <h3>Recommended next actions</h3>
      <ul class="seat-actions-list">${actions.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
    </div>
  `;

  if (!state.transcript.length) {
    state.transcript = [
      {
        role: 'agent',
        label: `${seat.seatLabel || 'Governed seat'} • ${seat.modelVersion || 'v01'}`,
        timestamp: new Date().toISOString(),
        message: seat.operatorSummary || 'This governed seat is connected and ready.'
      }
    ];
  }
  renderAgentTranscript();
}

function renderAgentTranscript() {
  if (!state.transcript.length) {
    agentTranscript.innerHTML = '<p class="empty-state">Operator and agent messages will appear here. This lane stays advisory until wider module workflows are proven.</p>';
    return;
  }

  agentTranscript.innerHTML = state.transcript.map((entry) => `
    <article class="agent-message ${escapeHtml(entry.role)}">
      <div class="agent-message-meta">
        <strong>${escapeHtml(entry.label || entry.role)}</strong>
        <span>${escapeHtml(formatDate(entry.timestamp))}</span>
      </div>
      <p>${escapeHtml(entry.message)}</p>
      ${Array.isArray(entry.nextSteps) && entry.nextSteps.length
        ? `<ul class="mini-list">${entry.nextSteps.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
        : ''}
    </article>
  `).join('');
}

function renderWarehouse(locations = [], receivingKeys = [], movements = []) {
  const openKeys = receivingKeys.filter((item) => item.status === 'open');
  openTrkCount.textContent = `${openKeys.length} open TRK${openKeys.length === 1 ? '' : 's'}`;
  warehouseLocationCodes.innerHTML = locations.map((item) => `<option value="${escapeHtml(item.code)}"></option>`).join('');

  renderTable(locationTable, [
    { label: 'Location', render: (row) => `<strong>${escapeHtml(row.code)}</strong>` },
    { label: 'Type', render: (row) => escapeHtml(row.locationType) },
    { label: 'Status', render: (row) => escapeHtml(row.status) },
    { label: 'Capacity', render: (row) => escapeHtml(row.capacity ?? 'Not set') }
  ], locations);
  renderTable(trkTable, [
    { label: 'TRK', render: (row) => `<strong>${escapeHtml(row.keyCode)}</strong>` },
    { label: 'UPC / SKU', render: (row) => `${escapeHtml(row.upc)}<br><span>${escapeHtml(row.sku)}</span>` },
    { label: 'Qty', render: (row) => escapeHtml(row.quantity) },
    { label: 'Location', render: (row) => escapeHtml(row.destinationLocation || row.receivingLocation) },
    { label: 'Status', render: (row) => escapeHtml(row.status) },
    { label: 'Created', render: (row) => escapeHtml(formatDate(row.createdAt)) }
  ], receivingKeys);
  renderTable(movementTable, [
    { label: 'Time', render: (row) => escapeHtml(formatDate(row.createdAt)) },
    { label: 'Movement', render: (row) => `<strong>${escapeHtml(row.movementType)}</strong>` },
    { label: 'SKU / Qty', render: (row) => `${escapeHtml(row.sku)} / ${escapeHtml(row.quantity)}` },
    { label: 'From', render: (row) => escapeHtml(row.fromLocation || '-') },
    { label: 'To', render: (row) => escapeHtml(row.toLocation || '-') },
    { label: 'Reason', render: (row) => escapeHtml(row.reason || '-') }
  ], movements.slice(0, 25));
}

function showTrkLabel(receivingKey) {
  trkLabelCode.textContent = receivingKey.keyCode;
  trkLabelProduct.textContent = `${receivingKey.sku} | UPC ${receivingKey.upc}`;
  trkLabelQuantity.textContent = `Pallet quantity: ${receivingKey.quantity}`;
  trkLabel.classList.remove('hidden');
  if (window.JsBarcode) {
    window.JsBarcode('#trkBarcode', receivingKey.keyCode, { format: 'CODE128', displayValue: true, height: 54, margin: 4 });
  }
}

function renderFulfillment(products = [], orders = []) {
  const pendingHv = orders.filter((item) => item.status === 'awaiting_hv_verification').length;
  hvOrderCount.textContent = `${pendingHv} HV check${pendingHv === 1 ? '' : 's'} pending`;
  renderTable(productTable, [
    { label: 'SKU', render: (row) => `<strong>${escapeHtml(row.sku)}</strong><br><span>${escapeHtml(row.upc || 'No UPC')}</span>` },
    { label: 'Unit weight', render: (row) => escapeHtml(row.unitWeight) },
    { label: 'Case qty', render: (row) => escapeHtml(row.caseQuantity) },
    { label: 'Control', render: (row) => row.highValue ? '<span class="hv-notice">HV</span>' : 'Standard' },
    { label: 'Source', render: (row) => escapeHtml(row.sourceSystem) }
  ], products);
  renderTable(fulfillmentOrderTable, [
    { label: 'Order', render: (row) => `<strong>${escapeHtml(row.externalOrderId || row.id)}</strong><br><span>${escapeHtml(row.status)}</span>` },
    { label: 'Pick sequence', render: (row) => `<div class="pick-sequence">${row.pickPlan.map((line) => `
      <div><strong>${line.pickSequence}. ${escapeHtml(line.sku)}</strong> x${escapeHtml(line.quantity)} (${escapeHtml(line.unitWeight)} each)
      <span>${line.palletLayer === 'base' ? 'Pallet base' : 'Stack after heavier items'}${line.boxedItemConsolidation ? ' | Boxed-item consolidation' : ''}${line.highValue ? ' | HV controlled' : ''}</span></div>`).join('')}</div>` },
    { label: 'Exceptions', render: (row) => {
      const shortages = row.pickPlan.filter((line) => line.shortageQuantity > 0);
      const hv = row.highValueSkus || [];
      return `${shortages.length ? `${shortages.length} shortage(s)` : 'Inventory ready'}<br>${hv.length ? `<span class="hv-notice">HV: ${escapeHtml(hv.map((item) => item.sku).join(', '))}</span>` : 'No HV SKUs'}`;
    } },
    { label: 'Action', render: (row) => {
      if (row.status === 'picking') return `<button class="btn btn-primary" type="button" data-action="complete-picking" data-id="${escapeHtml(row.id)}">Complete picking</button>`;
      if (row.status === 'awaiting_hv_verification') return `<button class="btn btn-primary" type="button" data-action="verify-hv" data-id="${escapeHtml(row.id)}">Verify HV SKUs</button>`;
      if (row.status === 'ready_for_pallet_prep') return '<span>Ready for SIL pallet prep</span>';
      return `<span>${escapeHtml(row.status)}</span>`;
    } }
  ], orders);
  bindFulfillmentActions(orders);
}

function bindFulfillmentActions(orders) {
  fulfillmentOrderTable.querySelectorAll('[data-action="complete-picking"]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await requestJson(`/api/fulfillment/orders/${button.dataset.id}/complete-picking`, {
          method: 'POST', body: JSON.stringify({ workspaceKey: state.identity.workspaceKey, ownerUid: state.identity.ownerUid })
        });
        await loadDashboard();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
  fulfillmentOrderTable.querySelectorAll('[data-action="verify-hv"]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        const order = orders.find((item) => item.id === button.dataset.id);
        const verifications = [];
        for (const item of order.highValueSkus || []) {
          const quantity = window.prompt(`Verify HV SKU ${item.sku}. Enter counted quantity:`, String(item.expectedQuantity));
          if (quantity === null) return;
          verifications.push({ sku: item.sku, quantity: Number(quantity) });
        }
        await requestJson(`/api/fulfillment/orders/${button.dataset.id}/verify-high-value`, {
          method: 'POST', body: JSON.stringify({ workspaceKey: state.identity.workspaceKey, ownerUid: state.identity.ownerUid, verifications })
        });
        await loadDashboard();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
}

async function loadDashboard() {
  try {
    const [dashboard, governanceResponse, forecastResponse, agentSeatResponse, movementResponse, productResponse, fulfillmentResponse] = await Promise.all([
      requestJson(`/api/dashboard/overview?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`),
      requestJson(`/api/governance/cases?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`),
      requestJson(`/api/cross-module/forecast?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`),
      requestJson(`/api/agent/seat?moduleKey=fusion&workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}&organizationName=${encodeURIComponent(state.identity.organizationName)}`),
      requestJson(`/api/warehouse/movements?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`),
      requestJson(`/api/fulfillment/products?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`),
      requestJson(`/api/fulfillment/orders?workspaceKey=${encodeURIComponent(state.identity.workspaceKey)}`)
    ]);

    const { metrics, recent, inventorySummary } = dashboard;
    const relevantSignals = forecastResponse.signals || [];
    const totalUnits = inventorySummary.reduce((sum, item) => sum + Number(item.totalQuantity || 0), 0);
    const openWorkOrders = (recent.workOrders || []).filter((item) => item.status !== 'executed');
    const reservationRows = recent.reservations || [];

    metricReceiptCount.textContent = String(metrics.receiptCount);
    metricSkuCount.textContent = String(metrics.skuCount);
    metricReservationCount.textContent = String(metrics.reservationCount);
    metricOpenWorkOrderCount.textContent = String(metrics.openWorkOrderCount || openWorkOrders.length);
    metricDemandSignalCount.textContent = String(relevantSignals.length);

    metricReceiptNote.textContent = `${metrics.totalUnits || totalUnits} total units across received inventory.`;
    metricSkuNote.textContent = `${metrics.bomCount} BOM structures currently defined.`;
    metricReservationNote.textContent = `${reservationRows.length} reservation rows currently holding material.`;
    metricWorkOrderNote.textContent = `${metrics.workOrderCount} total work orders created.`;
    metricDemandSignalNote.textContent = `${relevantSignals.length} Marengo-linked demand signals for ${state.identity.organizationName}.`;

    renderTable(
      inventoryTable,
      [
        { label: 'SKU', render: (row) => `<strong>${escapeHtml(row.sku)}</strong>` },
        { label: 'Units', render: (row) => escapeHtml(row.totalQuantity) },
        { label: 'Receipts', render: (row) => escapeHtml(row.receiptCount) },
        { label: 'Last receipt', render: (row) => escapeHtml(formatDate(row.lastReceivedAt)) }
      ],
      inventorySummary
    );

    renderTable(
      reservationTable,
      [
        { label: 'SKU', render: (row) => `<strong>${escapeHtml(row.sku)}</strong>` },
        { label: 'Quantity', render: (row) => escapeHtml(row.quantity) },
        { label: 'Product', render: (row) => escapeHtml(row.productId || 'Unassigned') },
        { label: 'Intent', render: (row) => escapeHtml(row.intentKey || 'Legacy hold') },
        { label: 'Created', render: (row) => escapeHtml(formatDate(row.createdAt)) }
      ],
      reservationRows
    );

    renderTable(
      workOrderTable,
      [
        { label: 'Work order', render: (row) => `<strong>${escapeHtml(row.id)}</strong>` },
        { label: 'Product', render: (row) => escapeHtml(row.productId) },
        { label: 'Quantity', render: (row) => escapeHtml(row.quantity) },
        { label: 'Due date', render: (row) => escapeHtml(formatDate(row.dueDate)) },
        { label: 'Status', render: (row) => escapeHtml(row.status) },
        {
          label: 'Actions',
          render: (row) => `
            <div class="table-actions">
              ${row.status === 'created' ? `<button class="btn btn-secondary" type="button" data-action="set-status" data-id="${escapeHtml(row.id)}" data-status="released">Release</button>` : ''}
              ${row.status === 'released' ? `<button class="btn btn-secondary" type="button" data-action="set-status" data-id="${escapeHtml(row.id)}" data-status="in_progress">Start</button>` : ''}
              ${(row.status === 'released' || row.status === 'in_progress' || row.status === 'created') ? `<button class="btn btn-primary" type="button" data-action="execute" data-id="${escapeHtml(row.id)}">Execute</button>` : ''}
            </div>
          `
        }
      ],
      recent.workOrders || []
    );

    renderTable(
      bomTable,
      [
        { label: 'Product', render: (row) => `<strong>${escapeHtml(row.productId)}</strong>` },
        { label: 'Components', render: (row) => escapeHtml(row.components.map((component) => `${component.sku} x${component.quantity}`).join(', ')) }
      ],
      recent.boms || []
    );

    renderTable(
      governanceTable,
      [
        { label: 'Case', render: (row) => `<strong>${escapeHtml(row.id)}</strong><br /><span>${escapeHtml(row.title || 'Fusion governance review')}</span>` },
        { label: 'Lane', render: (row) => escapeHtml(row.reviewLane || row.category || 'Planning Review Desk') },
        { label: 'Risk', render: (row) => escapeHtml(row.riskLevel || 'medium') },
        { label: 'Route', render: (row) => escapeHtml(row.route || 'governed_review') },
        { label: 'Status', render: (row) => escapeHtml(row.status || 'pending_review') },
        {
          label: 'Latest review',
          render: (row) => {
            const latest = Array.isArray(row.reviews) && row.reviews.length ? row.reviews[row.reviews.length - 1] : null;
            if (!latest) return 'Awaiting review';
            return `${escapeHtml(latest.seat)}: ${escapeHtml(latest.decision)}<br /><span>${escapeHtml(formatDate(latest.timestamp))}</span>`;
          }
        },
        {
          label: 'Actions',
          render: (row) => row.status === 'pending_review'
            ? '<span>Awaiting Encompax council</span>'
            : `<span>${escapeHtml(row.status || 'reviewed')}</span>`
        }
      ],
      governanceResponse.cases || []
    );

    renderTable(
      forecastTable,
      [
        { label: 'Product', render: (row) => `<strong>${escapeHtml(row.productId)}</strong>` },
        { label: 'Workspace', render: (row) => escapeHtml(row.workspaceKey || state.identity.workspaceKey) },
        { label: 'Organization', render: (row) => escapeHtml(row.organizationName || state.identity.organizationName) },
        { label: 'Pressure', render: (row) => escapeHtml(row.pressureLabel || 'watch') },
        { label: 'Confidence', render: (row) => escapeHtml(row.confidence) },
        { label: 'Recommended build', render: (row) => escapeHtml(row.recommendedQty) },
        { label: 'Window', render: (row) => escapeHtml(row.demandWindow || 'Not provided') }
      ],
      relevantSignals.slice(0, 8)
    );

    renderAgentSeat(agentSeatResponse.seat || {});
    renderWarehouse(recent.locations || [], recent.receivingKeys || [], movementResponse.movements || []);
    renderFulfillment(productResponse.products || [], fulfillmentResponse.orders || []);
    bindTableActions();
    setConnectivityState('API connected', `Fusion API reachable and desk synchronized for ${state.identity.organizationName}.`);
  } catch (error) {
    setConnectivityState('API unavailable', error.message);
    const errorHtml = `<div class="status-banner error">The workflow desk cannot reach the Fusion API yet: ${escapeHtml(error.message)}</div>`;
    inventoryTable.innerHTML = errorHtml;
    reservationTable.innerHTML = errorHtml;
    workOrderTable.innerHTML = errorHtml;
    bomTable.innerHTML = errorHtml;
    governanceTable.innerHTML = errorHtml;
    forecastTable.innerHTML = errorHtml;
    agentSeatSummary.innerHTML = errorHtml;
  }
}

function bindTableActions() {
  workOrderTable.querySelectorAll('[data-action="set-status"]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await requestJson(`/api/workorder/${button.dataset.id}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: button.dataset.status })
        });
        await loadDashboard();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  workOrderTable.querySelectorAll('[data-action="execute"]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await requestJson(`/api/workorder/${button.dataset.id}/execute`, {
          method: 'POST',
          body: JSON.stringify({})
        });
        await loadDashboard();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

}

function parseComponents(rawValue) {
  return rawValue
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [sku, quantity] = line.split(',').map((part) => part.trim());
      if (!sku || !quantity) {
        throw new Error(`Invalid component line "${line}". Use SKU,quantity.`);
      }
      return {
        sku,
        quantity: Number(quantity)
      };
    });
}

function parseProductRows(rawValue, sourceSystem) {
  return rawValue.split('\n').map((line) => line.trim()).filter(Boolean).filter((line, index) => index > 0 || !line.toLowerCase().startsWith('sku,')).map((line) => {
    const [sku, upc, unitWeight, caseQuantity, highValue] = line.split(',').map((part) => part.trim());
    if (!sku || unitWeight === undefined || !caseQuantity) throw new Error(`Invalid product row "${line}".`);
    return { sku, upc, unitWeight: Number(unitWeight), caseQuantity: Number(caseQuantity), highValue: highValue.toLowerCase() === 'true', sourceSystem };
  });
}

function parseOrderLines(rawValue) {
  return rawValue.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [sku, quantity] = line.split(',').map((part) => part.trim());
    if (!sku || !quantity) throw new Error(`Invalid order line "${line}".`);
    return { sku, quantity: Number(quantity) };
  });
}

async function handleFormSubmit(form, requestFactory, onSuccess) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = 'Working...';

    try {
      const payload = requestFactory(new FormData(form));
      const response = await requestJson(payload.pathname, {
        method: payload.method || 'POST',
        body: JSON.stringify(payload.body || {})
      });
      form.reset();
      applyIdentityToShell();
      await onSuccess(response, payload.body || {});
      setConnectivityState('API connected', `Fusion API reachable and desk synchronized for ${state.identity.organizationName}.`);
    } catch (error) {
      window.alert(error.message);
      setConnectivityState('Action blocked', error.message);
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  });
}

async function waitForInitialAuthState() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user || null);
    });
  });
}

async function loadUserProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

async function hydrateIdentity() {
  try {
    const launchCode = params.get('encompax_launch');
    if (launchCode) {
      const response = await fetch(apiUrl('/api/auth/encompax/redeem'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: launchCode })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.customToken) throw new Error(result.error || 'Fusion launch authorization failed.');
      await signInWithCustomToken(auth, result.customToken);
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('encompax_launch');
      window.history.replaceState({}, '', cleanUrl);
    }

    const user = auth.currentUser || await waitForInitialAuthState();
    if (!user) {
      window.location.replace('https://www.encompax.com/workspace.html?module=fusion&intent=signin&source=fusion');
      return false;
    }
    state.user = user;
    state.profile = await loadUserProfile(user.uid);
    if (String(state.profile?.moduleAccess?.fusion || '').toLowerCase() !== 'active') {
      throw new Error('Active Fusion access is required for this account.');
    }
    if (!['manufacturing', 'distribution'].includes(state.profile?.fusionOperatingModel)) {
      throw new Error('Select a Fusion operating model in your Encompax profile before launch.');
    }
    state.identity = buildIdentity(user, state.profile);
    applyIdentityToShell();
    return true;
  } catch (error) {
    console.error('Failed to load Fusion identity context', error);
    window.alert(error.message || 'Fusion access could not be verified.');
    window.location.replace('https://www.encompax.com/workspace.html?module=fusion&intent=signin&source=fusion');
    return false;
  }
}

handleFormSubmit(
  receiveForm,
  (formData) => ({
    pathname: '/api/inventory/receive',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      sku: formData.get('sku'),
      quantity: Number(formData.get('quantity')),
      location: formData.get('location')
    }
  }),
  async () => {
    await loadDashboard();
  }
);

handleFormSubmit(
  locationForm,
  (formData) => ({
    pathname: '/api/warehouse/locations',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      code: formData.get('code'),
      locationType: formData.get('locationType'),
      capacity: formData.get('capacity') || null
    }
  }),
  async () => loadDashboard()
);

handleFormSubmit(
  trkForm,
  (formData) => ({
    pathname: '/api/warehouse/trks',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      upc: formData.get('upc'),
      sku: formData.get('sku'),
      quantity: Number(formData.get('quantity')),
      palletReference: formData.get('palletReference'),
      receivingLocation: formData.get('receivingLocation')
    }
  }),
  async (response) => {
    showTrkLabel(response.receivingKey);
    await loadDashboard();
  }
);

handleFormSubmit(
  putAwayForm,
  (formData) => ({
    pathname: `/api/warehouse/trks/${encodeURIComponent(formData.get('keyCode'))}/put-away`,
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      destinationLocation: formData.get('destinationLocation')
    }
  }),
  async () => loadDashboard()
);

printTrkButton?.addEventListener('click', () => window.print());

handleFormSubmit(
  inventoryAdjustmentForm,
  (formData) => ({
    pathname: '/api/warehouse/inventory-adjustments',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      inventoryId: formData.get('inventoryId'),
      quantityDelta: Number(formData.get('quantityDelta')),
      destinationLocation: formData.get('destinationLocation') || null,
      reason: formData.get('reason')
    }
  }),
  async () => loadDashboard()
);

handleFormSubmit(
  productImportForm,
  (formData) => ({
    pathname: '/api/fulfillment/products',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      products: parseProductRows(String(formData.get('products') || ''), String(formData.get('sourceSystem') || 'connected_product_data'))
    }
  }),
  async () => loadDashboard()
);

handleFormSubmit(
  fulfillmentOrderForm,
  (formData) => ({
    pathname: '/api/fulfillment/orders',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      externalOrderId: formData.get('externalOrderId'),
      lines: parseOrderLines(String(formData.get('lines') || ''))
    }
  }),
  async () => loadDashboard()
);

handleFormSubmit(
  bomForm,
  (formData) => ({
    pathname: '/api/bom',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      productId: formData.get('productId'),
      components: parseComponents(String(formData.get('components') || ''))
    }
  }),
  async () => {
    await loadDashboard();
  }
);

handleFormSubmit(
  planForm,
  (formData) => {
    const body = {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      operatingModel: state.identity.operatingModel,
      productId: formData.get('productId'),
      quantity: Number(formData.get('quantity')),
      dueDate: formData.get('dueDate') || null
    };
    lastPlanRequest = body;
    return {
      pathname: '/api/schedule',
      body
    };
  },
  async (response) => {
    lastPlanResponse = response.plan;
    lastPlanRequest = response.plan?.request || lastPlanRequest;
    renderPlanningResult(response.plan);
    await loadDashboard();
  }
);

handleFormSubmit(
  forecastForm,
  (formData) => ({
    pathname: '/api/cross-module/forecast',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      sourceModule: 'marengo',
      productId: formData.get('productId'),
      recommendedQty: Number(formData.get('recommendedQty')),
      demandWindow: formData.get('demandWindow'),
      confidence: Number(formData.get('confidence') || 0),
      pressureLabel: formData.get('pressureLabel'),
      summary: formData.get('summary')
    }
  }),
  async (_, body) => {
    if (body.productId) {
      planForm.productId.value = body.productId;
    }
    await loadDashboard();
  }
);

handleFormSubmit(
  workOrderForm,
  (formData) => ({
    pathname: '/api/workorder',
    body: {
      workspaceKey: state.identity.workspaceKey,
      organizationName: state.identity.organizationName,
      ownerUid: state.identity.ownerUid,
      productId: formData.get('productId'),
      quantity: Number(formData.get('quantity')),
      dueDate: formData.get('dueDate') || null
    }
  }),
  async () => {
    await loadDashboard();
  }
);

handleFormSubmit(
  agentIntentForm,
  (formData) => ({
    pathname: '/api/agent/intent',
    body: {
      moduleKey: 'fusion',
      userId: state.identity.ownerUid || 'workspace-operator',
      provider: 'stub',
      activeView: state.activeView,
      riskLevel: formData.get('riskLevel'),
      message: formData.get('message'),
      context: {
        moduleKey: 'fusion',
        workspaceKey: state.identity.workspaceKey,
        organizationName: state.identity.organizationName,
        ownerUid: state.identity.ownerUid,
        productId: formData.get('productId') || null
      }
    }
  }),
  async (response, body) => {
    state.transcript.push({
      role: 'user',
      label: `${state.identity.firstName} • operator`,
      timestamp: new Date().toISOString(),
      message: body.message
    });

    state.transcript.push({
      role: 'agent',
      label: `${response.agentMessage?.seatLabel || 'Governed seat'} • ${response.agentMessage?.modelVersion || 'v01'}`,
      timestamp: new Date().toISOString(),
      message: response.agentMessage?.summary || response.intent || 'Governed response ready.',
      nextSteps: response.agentMessage?.nextSteps || response.nextSteps || []
    });

    if (response.seat) {
      renderAgentSeat(response.seat);
    } else {
      renderAgentTranscript();
    }
  }
);

refreshDeskButton.addEventListener('click', () => {
  loadDashboard();
});

shellSearch?.addEventListener('input', (event) => {
  const query = String(event.target.value || '').trim().toLowerCase();
  document.querySelectorAll('.searchable-card').forEach((card) => {
    const haystack = `${card.textContent || ''} ${card.getAttribute('data-search') || ''}`.toLowerCase();
    card.style.display = !query || haystack.includes(query) ? '' : 'none';
  });
});

fusionViewNav?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-target-view]');
  if (button) activateView(button.dataset.targetView);
});

state.activeView = window.location.hash.replace('#', '') || 'overview';
if (await hydrateIdentity()) loadDashboard();
