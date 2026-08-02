# Fusion Single-Site Operating Model Contract

Fusion is a planning support function between Marengo demand intelligence and downstream SIL execution. Each Encompax organization must select exactly one Fusion operating model during profile setup.

## Manufacturing

Inputs:

- Marengo product forecasts and demand pressure
- procurement supply plans and inbound lead times
- raw-material receipts and on-hand inventory
- product BOMs and production rates by product line

Planning flow:

1. Translate forecast demand into required finished-goods quantity and timing.
2. Expand the request through the BOM.
3. Compare required components with raw-material inventory and inbound supply posture.
4. Schedule product-line capacity using the configured production rate.
5. Route completed output to Kardia QC.
6. After quality release, route output to SIL staging or finished-goods warehousing for later fulfillment.

## Distribution Center

Inputs:

- Marengo customer and SKU forecasts
- vendor replenishment lead times
- inbound finished-goods receipts and on-hand inventory
- order-fulfillment demand

Planning flow:

1. Translate demand into finished-goods availability and replenishment pressure.
2. Reserve finished-goods inventory for order fulfillment.
3. Create picking work.
4. Release completed picks to SIL pallet prep or staging locations.

Distribution mode does not create production orders or consume a raw-material BOM.

## Scope rules

- Allowed values are `manufacturing` and `distribution`.
- One organization has exactly one value; combined or per-request modes are invalid.
- The operating model belongs to the verified Encompax organization profile.
- Fusion clients may display the value but may not override it.
- A single account represents one site for the initial release.
- Multi-site, mixed-mode, and enterprise network planning are outside the initial release.

## Module responsibilities

- **Marengo:** forecast demand, customer pressure, timing, and planning signals.
- **Fusion:** inventory availability, replenishment/material readiness, production or picking plans, and governed release preparation.
- **Kardia:** manufacturing QC holds and quality release decisions.
- **SIL:** pallet prep, staging, finished-goods warehousing handoff, and shipment execution.
- **Iris:** financial exposure and approval controls when a planning commitment crosses governed thresholds.
