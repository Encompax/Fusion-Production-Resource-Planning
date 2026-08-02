# Distribution Order Fulfillment Contract

Fusion builds distribution pick orders from organization-scoped product master data and available inventory. The product connection must provide SKU, unit weight, case quantity, and high-value status; UPC and description are recommended.

## Pick sequencing

- Lines are ranked by unit weight from heaviest to lightest.
- The heaviest line is identified as the pallet base.
- Remaining lines are stacked after heavier products.
- Ties use total line weight and then SKU for deterministic output.
- Pick-location suggestions come from the organization's available inventory receipts.

## Case and each handling

Fusion calculates full-case count and remaining each quantity for every order line. A remaining non-case quantity with unit weight at or below five pounds is flagged for boxed-item consolidation. The threshold is a prototype default and can later become an organization handling policy.

## High-value control

High-value classification is inherited from the connected product master and cannot be selected by the picker for an individual order.

1. The pick plan marks every HV line.
2. Completing the pick moves an order containing HV lines to `awaiting_hv_verification`.
3. The picker or verifier confirms each HV SKU and expected quantity at the end of the order.
4. Fusion records verifier identity and timestamp.
5. Only then does the order move to `ready_for_pallet_prep` for SIL handoff.

Orders without HV lines can move directly from completed picking to pallet prep. Orders with inventory shortages remain blocked in `shortage_review`.

## Prototype integration boundary

The current product loader accepts structured rows for rapid testing. Production connectivity should map customer ERP, WMS, PIM, or item-master fields into the same organization-scoped API contract. Scanner-based HV verification and role separation can be strengthened after Firebase identity is enforced server-side.
