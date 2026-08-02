# Fusion Production Resource Planning

Fusion Production Resource Planning is the Encompax family module for governed inventory intake, material reservations, BOM visibility, work-order posture, and production scheduling coordination.

## Current repo state

Fusion now has two distinct layers:

- A runnable local API and web scaffold for production-planning behaviors
- A shared Encompax federation shell for rollout-safe module access, support posture, and workspace identity alignment

The current hardening goal is not to market Fusion as a finished ERP. It is to bring Fusion into the same workspace, support, and launch contract already used across SIL, Marengo, and Kardia.

## Repository structure

- `apps/web`: static module shell and lightweight web surface
- `apps/api`: planning and governance API scaffold
- `services`: inventory, scheduling, repo, database, and agent support code
- `packages/shared`: shared domain contracts and constants
- `docs`: architecture and implementation notes
- `data`: local sqlite and governance-case development data
- `tests`: current local test coverage

## Quick start

1. Install Node.js 20+
2. Run the API server:
   - `npm run dev:api`
3. In a second terminal, run the web server:
   - `npm run dev:web`
4. Open `http://localhost:3000`

The API health endpoint is available at `http://localhost:3001/health`.

The first real operator workflow desk is available at `http://localhost:3000/workflow.html`. API routes require a Firebase bearer token from an active Encompax Fusion profile. Local API development therefore also requires Application Default Credentials for the `encompax-prod` Firebase project.

Fusion launches from the signed-in Encompax workspace through a single-use, 60-second exchange code. The API reloads the verified `users/{uid}` profile for every request and derives `orgScope`, `fusionOperatingModel`, organization, and owner identity server-side. Browser-supplied scope values are never authorization inputs.

Fusion planning exceptions and high-risk assistant requests publish to the central Encompax Platform Overview contract. Fusion displays the organization-scoped decision feed but cannot approve its own cases. The Fusion support agent remains advisory and can escalate to the council; only a central `EXECUTE_ALLOWED` disposition may authorize a governed action.

## Hosting posture

Fusion is staged to align with the Encompax hosted module pattern:

- hosting site: `encompax-fusion`
- target domain: `fusion.encompax.io`
- static hosting entry: `apps/web/public`

See [FUSION_RELEASE_CHECKLIST.md](FUSION_RELEASE_CHECKLIST.md) for go-live review items.

## Current product direction

The first safe Fusion rollout should emphasize:

- inventory intake visibility
- reservation posture
- BOM readiness
- scheduling review

See [docs/fusion-enterprise-blueprint.md](docs/fusion-enterprise-blueprint.md) for the enterprise MRP structure, human-agent collaboration model, and rollout sequencing inside the Encompax module family.

Later expansion can connect Fusion into SIL execution pressure, Marengo forecasting posture, Iris finance controls, and reviewed agent assistance after the planning model is trusted.
