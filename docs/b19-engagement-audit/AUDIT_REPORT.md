# Product engagement audit

## Scope and findings

Inspected the product, view and like schemas and interfaces; product, view and like services; product controller/routes; JWT cookie authentication middleware; existing audit script and isolated integration tests. Parent products own engagement counters. View and Like records use ObjectId member and product references and `PRODUCT` group; variant selection does not introduce a separate engagement key. The schema defaults both counters to zero and validates nonnegative safe integers. Schemas declare compound unique member/group/product indexes and supporting group/product indexes, with auto-creation and auto-indexing disabled on the engagement collections. A transaction and a conditional counter update keep each record change and counter change together; duplicate requests are idempotent. Existing like/unlike and view logic was retained.

Confirmed response inconsistency: old product documents without `productViews` could omit that field in both list and detail JSON. Detail also handled invalid likes differently from list. `src/model/Product.service.ts` now applies the existing counter validation/zero representation to both counters for guest and authenticated list/detail results, without writing or resetting the database. It rejects invalid stored counter values rather than silently treating them as valid. The pre-existing literal-search change in that file was preserved. `tests/engagement-contract.test.cjs` adds regression checks; `tests/engagement.test.cjs` now also checks that list sorts do not create views and that likes do not change views.

## Configured database: read-only audit, 2026-12-21

- Nine products; all have `productViews`, one lacks `productLikes`. All views counters match the zero View records; the single missing likes field differs from the canonical zero Like records. The proposed zero is a dry-run observation, not a database update.
- `views` exists with zero records, no malformed/duplicate/orphan records, and only its `_id` index. `likes` does not exist. Both required compound unique indexes are absent.
- The deployment advertises replica-set sessions. A read-only snapshot transaction was started and aborted successfully; write-transaction permissions on the configured deployment were not tested.
- The local environment's `B18_ENGAGEMENT_READY` flag is not `true`. The product service deliberately fails closed for authenticated detail views and like/unlike while this guard or the required indexes are missing. An anonymous request to the already-running backend on port 5001 returned HTTP 200, eight products, valid guest `isLiked: false` fields and `Cache-Control: private, no-store`.

The guest GET above was read-only with respect to engagement records, but the existing `express-session` configuration uses `saveUninitialized: true` and may have persisted an anonymous session. No session was deleted or otherwise changed by this audit. No live engagement write tests, counter updates, collection creations, index builds or migrations were performed.

## Approval required for activation

Do not turn on the gate as a workaround. With the old writers stopped and a verified backup, review and approve initialization of the one missing `productLikes` value and creation of the two unique indexes described in `docs/B18-engagement.md`, repeat the audit, and separately approve deployment readiness. Check write transaction permissions and independently review the current cookie, cross-origin and CSRF behavior. During this audit, separate working-tree changes to `src/app.ts` and `src/controller/memeber.controller.ts` introduced an origin allowlist, origin checks, and an HttpOnly SameSite=Lax cookie; those changes were preserved and are not part of this audit's implementation. The earlier B18 document describes the older middleware and is not a description of the current working tree. In particular, requests without an allowed Origin/Referer can now receive 403 before authentication, and the login JSON still returns an access token. Verify these security and frontend integration choices before activation. The original production data and index state can change after this audit.

## Verification

The main isolated replica-set suite passed its unique-view, list, like/unlike, concurrency, rollback and authenticated HTTP checks. Recovery passed after increasing its time allowance; two earlier 60-second attempts timed out on this host. A separate isolated full Express-app test verified the current origin middleware and cookie behavior, and a server process restart preserved the like. The standard suite passed with three opt-in isolated tests skipped, and the isolated tests were then run separately. Full details and limits are in TEST_RESULTS.md.
