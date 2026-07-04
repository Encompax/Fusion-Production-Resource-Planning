# Fusion PRP - Inventory & Scheduling Module Design

This document describes the initial design for the Fusion module responsible for receiving raw materials, managing inventory, and scheduling production or picking runs.

Key responsibilities

- Signal intake: receive inbound goods and create inventory records
- BOM resolution: map finished products to component requirements
- Scheduling: create work orders and picking plans using inventory, labor, and BOMs
- Governance integration: emit signals and request review/approval from Encompax governance flows when exceptions or approvals are required

Data shapes

- `InventoryItem` — records of received material with `sku`, `quantity`, `location`, and timestamps
- `BOM` — list of components required to build a finished good
- `WorkOrder` / `PickingRun` — units of scheduled work with `productId`, `quantity`, `dueDate`, and `status`

Simple flows

1. Receive: inbound logistics POSTs to `/api/inventory/receive` with shipment details. System validates, records, and emits an intake signal.
2. Plan: user or agent requests `/api/schedule` with `productId` and `quantity`. Scheduler resolves BOM and inventory coverage and returns a plan.
3. Execute: once plan is approved, create a `WorkOrder` or `PickingRun` and move to `execute` state; integrate labor assignment and track progress.

Next steps

- Add persistent store (Postgres, Mongo, or similar) and migrate in-memory services to repositories
- Implement BOM storage and a component-reservation engine
- Integrate the agent to submit governance review requests for exceptions or high-value runs
- Add authentication, roles, and audit trails
