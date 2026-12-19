# PHOENIX HUB — Customer Management 4.0 production release

Status: preparation only. No merge, deployment, environment change or backup execution authorized by this document.

## Release gates
- [ ] Owner confirms PR #28 head and required PHOENIX CI verify success for that exact head.
- [ ] Confirm Render service, linked main branch, auto-deploy setting, current deployed commit and ability to roll back. Disable auto-deploy before any later merge if deployment is not intended.
- [ ] Confirm production Node version matches CI Node 22; build npm ci; start npm start.
- [ ] Verify MongoDB replica set or supported sharded cluster with transactions, compatible driver/server, sufficient capacity and permissions to create indexes.
- [ ] Review startup legacy order linking by phone against production data, including duplicate/recycled phone numbers. Startup can mutate existing orders even with loyalty off.
- [ ] Run staging smoke tests with synthetic accounts and a separate database, never production customer data.
- [ ] Confirm backup and isolated restore rehearsal; record recovery point, duration and owner.
- [ ] Confirm owner approval of business rules and release window.

## Render environment
Keep existing secret values unchanged. Never paste secrets into PR, logs or chat.
| Variable | Expected |
| --- | --- |
| NODE_ENV | production |
| JWT_SECRET | Existing secret, at least 32 characters |
| ADMIN_PASSWORD | Existing strong secret |
| ADMIN_PATH | Existing private path, at least 10 characters including slash |
| MONGODB_URI | Existing production connection, TLS and restricted access |
| PORT | Render-provided value |
| LOYALTY_ENABLED | false initially; exact string true only after approval |
| NODE_VERSION | 22, subject to Render runtime verification |

Changing Render environment may restart/deploy the service; do not change it during preparation. Confirm actual configuration in dashboard. Do not rotate credentials casually.

## Backup and restore
Use provider-supported consistent snapshot/PITR if available. Verify backup eligibility, retention, encryption, access control and restore procedure. If unavailable, arrange a controlled write freeze and consistent database export using supported MongoDB tools. Include all application collections, indexes, orders, users, products, loyalty_accounts, loyalty_events and loyalty_order_guards where present. Record timestamp, database identity and deployed SHA without secrets. Restore to isolated database first; compare collection counts, indexes and representative order totals and balances. Do not restore over live production as a routine rollback. Agree RPO/RTO with owner before release.

## Staged rollout
1. After separate approval, merge only when required CI is green; keep auto-deploy controlled.
2. Deploy approved SHA with LOYALTY_ENABLED=false. Confirm startup, logs, login, existing checkout, admin orders, stock, chat and customer management. Rewards APIs should return enabled:false for authenticated requests; redemption must be rejected. Existing loyalty order settlement must still work.
3. In staging, enable loyalty and verify desktop/mobile profile and admin dashboard, tier boundaries, discounts, point earning, redemption, cancellation, concurrent operations and account isolation. Verify checkout UI redemption availability: API support alone is not a complete customer redemption UI.
4. Before production enablement, confirm no unexpected errors, backup readiness, and owner sign-off. Set LOYALTY_ENABLED=true only with explicit authorization. Verify startup/index creation and monitor logs, latency, checkout failures and balance reconciliation.
5. Do not award historical points automatically. Existing completed net spend determines tier. Policy: 1000 MNT earns one point; one point is 10 MNT; discounts 1/3/5/10 percent; no expiry; stacking allowed. Cancellation may create point debt; confirm owner acceptance before enabling.

## Rollback
If new checkout errors, incorrect totals, unauthorized access, inconsistent ledger or inventory occur, stop rollout. Disable LOYALTY_ENABLED with approval and verify restart. This stops new loyalty checkout and hides rewards APIs, but existing loyalty orders still require ledger-aware settlement. Preserve ledger collections and pricing snapshots. Do not roll back to code unaware of loyalty orders after any real loyalty transaction; use a compatible forward fix or ledger-aware known-good release. Freeze affected writes if needed, reconcile orders and ledger before reopening. Restore from backup only under an approved incident plan that accounts for subsequent valid writes. Never delete ledger collections to reset balances.

## Reconciliation and acceptance
Compare each account balance to sum of event deltas by userId, verify unique userId account and orderId/kind event indexes, investigate missing owners, and check order pricing snapshots and cancellation reversals. Use read-only checks, no automatic correction. Check positive and negative balances separately. Review access logs without exposing PII. Browser tests, production settings, backup restore and feature-off smoke tests are release gates, not presumed complete from CI.

## Sign-off
Owner: pending. CI for release head: pending. Render configuration: unverified. Backup/restore: unverified. Browser smoke: pending. Production enablement: not authorized.
