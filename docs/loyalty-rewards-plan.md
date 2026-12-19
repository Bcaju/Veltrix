# Customer Management 4.0 — proposal

## Scope and approval gate
Preserve 3.1 APIs, authentication, history, tier calculations and CI. No production behavior changes until policy approval. Proposed earn rate: one point per 1000 MNT of completed net paid order value, rounded down per order. Proposed tier discounts: Bronze 1%, Silver 3%, Gold 5%, VIP Diamond 10%. Existing tier thresholds unchanged. Redemption value, eligibility, stacking, expiry, historical backfill and refund rules require owner approval. No automatic retroactive awards by default.

## Implementation
1. Add append-only loyalty ledger with unique idempotency keys, user and order references, integer point deltas, reason and timestamps. Use atomic transactions on replica-set MongoDB or a verified equivalent; do not assume standalone MongoDB supports transactions.
2. Award on completed order transition; reverse on cancellation/refund according to approved policy. Ensure retries and concurrent updates cannot double award. Reconcile balances and audit manual adjustments.
3. Calculate discounts server-side from trusted product prices and approved eligibility; snapshot tier, discount and net total on order. Preserve existing order history and pricing for old orders. Do not trust client-submitted balances or discounts.
4. Add authenticated own-account rewards history and admin-only audited adjustments. Never expose another customer's ledger. Add customer and admin UI with safe text rendering.
5. Introduce feature flag default off; deploy additive schema/index changes, verify staging, enable only after owner approval.

## Automated test acceptance
Extend existing PHOENIX CI verify job. Add unit tests for earning boundaries, discount rounding and tier eligibility. Integration tests must use isolated MongoDB, replica set if transactions are used. Test duplicate and concurrent completion, cancellation/reversal, insufficient balance, replay, invalid inputs, unauthorized access and cross-account isolation, old orders, existing checkout and 3.1 regression. Verify feature-off behavior and no production secrets. Browser smoke test before release. Existing npm test and audit must pass. Do not merge until checks and policy review are complete.

This PR initially contains planning only; new loyalty implementation and automated tests are pending policy approval.
