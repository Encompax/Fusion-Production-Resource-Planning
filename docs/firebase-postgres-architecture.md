# Firebase and Postgres architecture for governance integration

## Recommended production target

Use a hybrid model:

- Firebase / Firestore for event-driven governance records, audit trails, and real-time operational visibility.
- PostgreSQL for transactional planning and workflow state, especially when you need relational consistency for production orders, BOMs, and inventory reservations.
- SQLite for local development and test execution.

## Suggested data split

### Firebase / Firestore
Store documents such as:
- governance cases
- council review events
- audit logs
- provider status snapshots
- user action approvals

### PostgreSQL
Store relational tables such as:
- users
- organizations
- work orders
- inventory movements
- reservations
- BOM structures

## Suggested API contract

Fusion keeps a stable read/projection API while Encompax owns the governance system of record:
- POST /api/governance/cases
- GET /api/governance/cases/:id
- GET /api/governance/cases

The former module-local review endpoint is disabled. Council decisions are written only through the authenticated Encompax Platform Overview API.

## Migration path

1. Keep SQLite for local Fusion planning development.
2. Add PostgreSQL as the transactional core for production planning data.
3. Publish governed signals to the central Encompax API.
4. Consume the organization-scoped module decision feed as a read-only projection.

## Environment variables

```env
ENCOMPAX_GOVERNANCE_API_BASE=https://api.encompax.io
DATABASE_URL=postgresql://user:password@localhost:5432/fusion_prp
```
