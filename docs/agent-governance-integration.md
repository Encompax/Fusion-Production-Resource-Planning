# Agent-to-Governance Integration for Fusion PRP

This note outlines the API and architecture pattern to use when connecting the Fusion Production Resource Planning module to Encompax-style governance review.

## Architectural pattern

1. The user submits a request through the Fusion agent or web experience.
2. The Fusion agent provides bounded production support and may request governance review, but it cannot choose the final route.
3. The Fusion API publishes the signal to Encompax Platform Overview, which applies charter gates and routes the four council seats:
   - ethos: policy
   - sentinel: risk
   - architect: design impact
   - meridian: operational fit
4. Encompax stores each reviewer checkpoint and the immutable decision audit trail.
5. Fusion consumes the module decision feed. Only `EXECUTE_ALLOWED` authorizes governed execution.

## Suggested endpoints

- POST /api/agent/intent
  - Accepts user intent and returns a governance case if the request should be governed.
- POST /api/governance/cases
  - Creates a new governance case.
- GET /api/governance/cases/:id
  - Returns the latest state of a governance case.
- GET /api/governance/cases
  - Projects the authenticated organization’s central Fusion decision feed.
- POST /api/governance/cases/:id/review
  - Disabled; council decisions must be completed in Encompax Platform Overview.

## Why this aligns with Encompax

This mirrors the Encompax governance model by separating:
- operational execution
- governance evaluation
- council review
- human override

It keeps the agent useful for everyday planning, while sending high-risk or policy-sensitive requests into an accountable review path.

Module-agent provider and model versions can change independently through the central registry. Those changes never grant the module agent governance-seat authority or permission to override an execution hold.
