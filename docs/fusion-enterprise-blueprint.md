# Fusion Enterprise Blueprint

Fusion should become the Encompax production resource planning control surface for material position, BOM discipline, capacity timing, and governed release decisions. The goal is not to mimic a generic ERP menu. The goal is to build the best operational MRP lane for a governed module family where planning, shipment, finance, quality, and future agents already share context.

## What makes Fusion different from a standalone MRP

- It can inherit demand posture from Marengo instead of forcing planners to work from disconnected forecasts.
- It can hand off execution pressure to SIL instead of stopping at an internal schedule.
- It can expose cost and variance posture to Iris instead of treating finance as a downstream spreadsheet exercise.
- It can attach quality holds, CAPA, and audit posture from Kardia before bad production decisions become release decisions.
- It can place all high-risk recommendations under Encompax governance before human or agent actions change inventory, schedules, or release timing.

## Enterprise-grade Fusion operating model

The first-class operating lanes should be:

1. Demand and intake posture
   - demand source alignment from Marengo forecasts, customer orders, and manual overrides
   - inbound material receipts, receiving exceptions, and supplier reliability signals

2. Inventory and availability control
   - on-hand by SKU and location
   - reserved versus free inventory
   - aging, shortages, safety stock, and replenishment posture

3. BOM and product structure governance
   - approved component structures
   - alternates and substitutions
   - revision posture and quality-linked release controls

4. Capacity and scheduling posture
   - labor hours
   - machine or line availability
   - due-date pressure
   - sequence planning and bottleneck visibility

5. Work-order and release control
   - create, review, release, execute, and close work orders
   - picking versus production mode
   - exception routing when material, quality, timing, or cost posture is out of policy

6. Cross-module escalation and coordination
   - SIL for shipment timing and downstream transportation consequences
   - Iris for cost pressure, margin posture, and CAPEX or labor control
   - Kardia for quality holds and controlled release decisions

## Human-agent collaboration model

Fusion should use agents as governed planning assistants, not autonomous operators.

Safe early agent roles:

- materials posture assistant
  - summarize shortage risk, low stock, and over-allocation patterns
- schedule review assistant
  - explain why a run is late-risk or line-constrained
- exception drafting assistant
  - prepare governance-ready review packets for substitutions, expedites, or schedule overrides
- cross-module readiness assistant
  - identify when a Fusion workspace is ready for shipment, finance, or quality expansion

Agent actions that should remain gated:

- altering BOM structures
- auto-releasing production work
- reallocating high-value or constrained inventory
- overriding quality or governance holds
- changing financial or contractual release posture

## Encompax governance model inside Fusion

Every important decision in Fusion should be classified into one of these governance lanes:

- routine operator action
  - safe receipt logging, low-risk data maintenance, normal work-order drafting
- governed review
  - substitutions, shortage exceptions, large reservations, expedite requests, late-risk moves
- human override required
  - policy conflicts, quality holds, material release against known shortage, cost or contract breach

The governance packet for a Fusion decision should include:

- workspace and org identity
- affected SKU, BOM, or work order
- shortage or availability context
- due-date and capacity pressure
- cross-module consequences
- recommended operator action
- supporting evidence and audit timestamps

## Recommended first rollout sequence

Phase 1: Material and BOM control
- inventory intake
- inventory position
- BOM setup
- reservation visibility

Phase 2: Planning review
- schedule planning
- shortage signals
- governed recommendation summaries

Phase 3: Work-order control
- create and review work orders
- execute with inventory consumption
- operator-facing exception posture

Phase 4: Cross-module expansion
- Marengo forecast pull-through
- SIL shipment coordination
- Iris cost posture
- Kardia quality hold integration

Phase 5: Agent seat expansion
- council-reviewed planning assistants
- explanation-first recommendations
- no autonomous execution without proven controls

## Real workflow buildout target

The first operator desk should support:

- receive material
- define or update a BOM
- run a planning review for a product and quantity
- create a work order from a reviewed plan
- see open reservations and work-order posture

That creates a credible path from material intake to governed release planning without pretending the full ERP is finished.
