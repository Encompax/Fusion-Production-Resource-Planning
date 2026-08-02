# Temporary Receiving Keys

A Temporary Receiving Key (TRK) identifies one counted inbound pallet between dock receipt and inventory put-away.

## Lifecycle

1. The receiver scans or enters the product UPC.
2. The receiver records the SKU, pallet quantity, optional vendor/ASN reference, and receiving location.
3. Fusion generates a unique Code 128-compatible TRK value and printable pallet label.
4. The pallet remains in `open` receiving status and is not available inventory.
5. During put-away, the operator scans the TRK and the destination location.
6. Fusion creates the available inventory receipt at that location, marks the TRK `put_away`, and records the movement.

A TRK cannot be put away twice.

## Prototype device support

The web workflow supports scanners that operate in keyboard-wedge mode over USB or Bluetooth. These scanners enter a UPC, TRK, or location barcode into the focused browser field and terminate the scan with Enter. This covers a broad class of handheld devices without a vendor SDK.

TRK labels use Code 128 so the generated key can contain the `TRK-` prefix. Browser print styles produce a compact four-inch label surface. Production printer support can later add ZPL, EPL, PDF, or print-service adapters without changing the TRK API or lifecycle.

## Current WMS boundary

The initial warehouse controls include:

- organization-scoped inventory location master
- receiving, reserve, pick, staging, pallet-prep, QC, and finished-goods location types
- TRK pallet receipt and put-away
- reason-required quantity and location adjustments
- append-only inventory movement history
- protection against negative inventory and repeated put-away

Slotting recommendations, directed put-away, cycle-count programs, mobile offline synchronization, printer discovery, and vendor-specific scanner APIs remain later maturity features.
