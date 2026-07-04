# Fusion Production Resource Planning

Fusion Production Resource Planning is the initial architecture for an MRP/ERP hybrid platform designed to sit within the Encompax Governance ecosystem. The first milestone establishes a modular foundation for:

- product and inventory planning
- procurement and production orchestration
- governance-aware collaboration through an embedded agent
- a simple web experience and API surface for future expansion

## Repository structure

- apps/web: lightweight web interface and static hosting
- apps/api: API surface for planning, agent, and governance workflows
- services/agent: embedded agent service for user-to-platform communications
- packages/shared: shared domain contracts and constants
- docs: architecture and implementation notes
This repository contains the Fusion module focused on inventory intake, BOM resolution, and scheduling for production or picking runs. See [docs/module-design.md](docs/module-design.md) for the module design and flows.
## Quick start

1. Install Node.js 20+
2. Run the API server:
   - npm run dev:api
3. In a second terminal, run the web server:
   - npm run dev:web
4. Open http://localhost:3000

The API health endpoint is available at http://localhost:3001/health.

## Roadmap

- add persistent storage and domain models
- implement planning and scheduling workflows
- connect the agent to governance APIs and approval flows
- introduce authentication, roles, and audit logging
