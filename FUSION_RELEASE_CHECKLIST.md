# Fusion Release Checklist

Last updated: July 12, 2026

## Before first public release

- Confirm `fusion.encompax.io` is pointed to the `encompax-fusion` hosting site
- Verify the new shared shell loads from `apps/web/public`
- Verify favicon, header, search shell, and support links match Encompax standards
- Verify signed-out users route into Encompax workspace/account flow
- Verify signed-in users show the correct greeting and workspace posture
- Confirm support emails resolve to:
  - `support@encompax.com`
  - `billing@encompax.com`
  - `security@encompax.com`

## Before broader rollout

- Decide the first supported planning lane:
  - inventory intake
  - reservations
  - BOM review
  - scheduling posture
- Confirm which local unpublished governance/admin additions should ship versus remain internal
- Add production-safe environment documentation for API and persistence expectations
- Add at least one meaningful automated test path beyond runtime smoke checks
- Decide whether the first live release is static-shell-only or includes exposed API posture

## Human go-live review

- Confirm module copy is rollout-safe and not over-promising ERP completeness
- Confirm package posture matches current Encompax workspace catalog
- Confirm expansion language aligns with SIL, Marengo, Kardia, Iris, and future agent rollout order
