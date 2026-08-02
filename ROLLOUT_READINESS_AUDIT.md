# Fusion Integration Readiness Audit

Last updated: August 1, 2026

## Audit scope

This audit maps the current Fusion implementation to the shared Encompax module contract already used by SIL, Marengo, Kardia, and Iris. The working tree contains active unpublished work, so this document records findings without normalizing or discarding those changes.

## Current implementation

Fusion is a functional local production-planning scaffold rather than a launch-only shell. The current code includes:

- inventory receipts and SKU summaries
- organization-scoped BOMs
- material reservations with repeat-planning deduplication
- work-order creation, status transitions, and execution
- scheduling posture and shortage detection
- Marengo-shaped demand-signal intake
- governance cases and human review decisions
- a compact workflow dashboard and an advisory agent seat
- Firebase Hosting and Cloud Run rewrite configuration

The initial product boundary is single-site and single-mode. Each organization must use exactly one operating model: manufacturing or distribution. See `docs/operating-model-contract.md`.

Current verification:

- `npm test`: 12 passing tests
- organization isolation is covered for inventory, reservations, and work orders
- repeated scheduling does not double-reserve material
- governance persistence and review transitions are covered
- `npm audit`: 2 moderate findings (`uuid` and transitive `tar`)

## API surface

### Operational reads

- `GET /api/dashboard/overview`
- `GET /api/inventory`
- `GET /api/inventory/summary`
- `GET /api/bom`
- `GET /api/bom/:productId`
- `GET /api/workorder`
- `GET /api/reservations`
- `GET /api/cross-module/forecast`
- `GET /api/agent/seat`
- `GET /api/governance/cases`
- `GET /api/governance/cases/:id`

### Operational writes

- `POST /api/inventory/receive`
- `POST /api/bom`
- `POST /api/schedule`
- `POST /api/workorder`
- `POST /api/workorder/:id/status`
- `POST /api/workorder/:id/execute`
- `POST /api/reservations/expire`
- `DELETE /api/reservations/:id`
- `POST /api/cross-module/forecast`
- `POST /api/agent/intent`
- `POST /api/governance/cases`
- `POST /api/governance/cases/:id/review`

### Public endpoints

- `GET /health`
- `GET /api/planning/summary` currently sits behind the global request guard but contains no workspace data

## Data model and workflow boundaries

### Transactional planning data

SQLite currently stores inventory, BOMs, BOM components, reservations, work orders, and demand signals. Repository methods generally accept `workspaceKey`, and the current schema carries organization and owner metadata where applicable.

The production contract should retain the repository boundary but replace local disk persistence with a durable transactional store before real customer operations. Cloud Run instance-local SQLite and JSON files are not durable or safe for concurrent instances.

### Governance data

Governance cases use JSON by default and optionally SQLite. Cases contain review routing and human decisions, but the store does not yet provide a production audit log with immutable transition records.

### Cross-module data

The current demand-signal contract is Marengo-oriented:

- source module
- product ID
- recommended quantity
- demand window
- confidence
- pressure label
- summary

This is a useful starting schema, but intake currently accepts arbitrary client POSTs and caller-selected organization scope. The integrated endpoint needs authenticated source identity, organization scope derived from the Encompax profile, an external event ID, idempotency, source timestamps, and a recorded audit outcome.

## Shared Encompax contract map

| Contract area | Current Fusion state | Required integration state |
| --- | --- | --- |
| Firebase identity | Browser loads Firebase Auth | API verifies Firebase bearer tokens |
| Launch exchange | No one-time launch-code API | Add short-lived, single-use Fusion launch and redeem endpoints |
| Module authorization | UI reads `moduleAccess.fusion` | API requires `moduleAccess.fusion === "active"` on every protected request |
| Organization scope | Query/body supplies `workspaceKey` | API derives `orgScope` from the verified Encompax profile |
| Data isolation | Repositories can filter by workspace | Scope becomes mandatory and cannot be overridden by clients |
| Cross-module intake | Generic Marengo-shaped forecast POST | Authenticated, idempotent SIL/Marengo/Kardia/Iris integration routes |
| Human approvals | Governance review scaffold exists | Explicit approval gates before release, execution, or material commitment |
| Audit history | Governance case snapshots and reviews | Append-only audit events for every planning and approval transition |
| Production persistence | SQLite and JSON files | Durable Firestore/Postgres-backed repositories |
| Browser API auth | Requests send JSON only | Requests attach the current Firebase ID token |
| CORS and caching | No explicit production policy | Allowlisted Encompax/Fusion origins and `no-store` for protected responses |
| Error contract | Route-specific ad hoc responses | Shared 400/401/403/404/409/500 JSON handling |

## Security and isolation findings

### Critical: caller-controlled organization scope

The API builds scope from URL query parameters and request bodies. A caller can request or write another workspace by changing `workspaceKey`. Repository filtering does not protect data when the filter itself is untrusted.

### Critical: production authentication contract is absent

`services/agent/auth.js` optionally checks `x-api-key` only when `FUSION_REQUIRE_AUTH=true`. It does not verify Firebase ID tokens, load the Encompax user profile, enforce Fusion module access, or derive organization scope.

### High: signed-out workflow fallback remains operational

The workflow UI constructs `guest-workspace` or query-derived identity when Firebase has no user. It then calls the API without a bearer token. The production workflow must stop at the access screen until authenticated launch redemption succeeds.

### High: local persistence is not production-safe

SQLite and JSON files are instance-local on Cloud Run. They can be lost on replacement, diverge across instances, and cannot provide reliable multi-instance transactions.

### High: mutations lack complete approval enforcement

Work-order execution, status changes, inventory receipt, BOM changes, reservation release, and forecast intake are callable without a verified human identity. Governance cases exist, but approval is not consistently required before consequential transitions.

### Medium: cross-module events lack provenance and idempotency

Demand signals have generated IDs but no required external event key, signed source identity, delivery status, or duplicate rejection contract.

### Medium: dependency maintenance remains

The current lockfile reports two moderate advisories. Upgrade `uuid` to a patched supported major and override or upgrade `tar`, then regenerate the lockfile and rerun the full test suite.

## Recommended implementation sequence

1. Add an isolated production API manifest and Firebase Admin authentication module.
2. Implement Fusion launch-code creation and redemption using the established Encompax collection and one-time transaction pattern.
3. Replace query/body scope helpers with authenticated request context derived from `users/{uid}.orgScope`.
4. Require active Fusion access server-side for all operational, governance, and integration routes.
5. Update the workflow client to attach Firebase bearer tokens and block signed-out fallback execution.
6. Add authenticated, idempotent cross-module intake contracts for Marengo demand, SIL capacity/shipment pressure, Kardia quality holds, and Iris financial approvals.
7. Add append-only audit events and enforce human approval before work-order release/execution and material commitments above governed thresholds.
8. Move production repositories to a durable store while retaining SQLite only for local development and migration tests.
9. Resolve dependency advisories, expand auth/isolation/integration tests, and deploy through a reviewed PR.

## First implementation boundary

The safest first PR should contain only the shared access boundary:

- Firebase bearer-token verification
- `moduleAccess.fusion === "active"` enforcement
- verified `orgScope` derivation
- one-time launch-code exchange
- authenticated browser requests
- negative tests for missing token, inactive access, absent organization scope, forged scope, expired launch code, and reused launch code

Operational workflow changes and cross-module automation should follow after this boundary is deployed and verified.
