# Initial architecture

## Goals

- provide a scalable foundation for an MRP/ERP hybrid platform
- embed an agent that translates user intent into governed actions
- keep the first implementation simple enough to iterate quickly

## Proposed layers

1. Web layer
   - serves a lightweight UI shell for dashboards and workflow entry points
2. API layer
   - exposes planning and agent routes for internal and future external use
3. Agent service
   - interprets prompts, builds recommended actions, and routes them to governance workflows
4. Shared contracts
   - centralizes message shapes, platform context, and capability definitions

## Current implementation status

- static web app shell is running locally
- stubbed API endpoints are ready for planning and agent interaction
- shared contracts define the initial message format for the embedded agent

## Next steps

- add persistence and domain entities
- connect the agent to live governance workflows
- add authentication and auditability
