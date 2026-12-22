# B21.1 verification

| Check | Result | Evidence |
|---|---|---|
| TypeScript typecheck / build | PASS | `npm run typecheck` and `npm run build`. |
| Standard tests | PASS | `npm test`: 72 passed, 5 skipped, 0 failed. Skips are opt-in database suites. |
| Checkout idempotency | PASS | Isolated database: identical and concurrently submitted keys returned one order; conflicting payload returned 409. |
| Payment methods and failures | PASS | Isolated tests covered CARD, PAYCO and KAKAO_PAY with success and failure. Failed payments left orders PAUSE and did not deduct stock. |
| Retry / concurrent confirmation | PASS | Failed PAYCO was retried as KAKAO_PAY on the same order; simultaneous confirmations with one key returned one payment, one stock deduction and one point. A conflicting payload and new attempts after payment were rejected. |
| Price change | PASS | Changed backend price produced 409/currentTotal; explicit matching confirmation updated the total and charged the new amount. |
| Rollback | PASS | An injected inventory update failure left the order PAUSE, no attempt, stock unchanged and points unchanged. |
| Stock and points | PASS | Shared inventory and existing per-variant inventory were both checked in an isolated replica set. Success decremented the appropriate inventory once; points incremented once under the existing active USER rule. |
| Authentication / ownership | PASS | Router-level HTTP checkout used a synthetic authenticated member; non-owned orders and cards were rejected. Full app-level HTTP origin behavior was not retested in this suite. |
| PENDING and recovery | PASS, limited | A synthetic persisted PENDING attempt was finalized with the same key/reference; repeated confirmations and a database disconnect/reconnect returned persisted state. An actual server-process crash during finalization was not injected. |
| Completion / admin | PASS, limited | Paid PROCESS → FINISH and rejection of manual PAUSE → PROCESS were tested in isolation. Admin EJS rendered the paid payment and appropriate control. Browser visual verification was not performed. |
| Saved demo cards | PASS | Adapted B21 isolated suite checked create/list/default/remove and ownership. Card-number and CVC rejection was checked by unit tests. |
| Production transaction capability | NOT VERIFIED | The previous read-only audit observed a replica set and successful read-only snapshot transaction; production write permissions were not tested. Unsupported deployments fail instead of claiming atomicity. |
| Legacy payment reconciliation | BLOCKED | Existing B21 PAID/PAUSE, unknown PENDING, or PROCESS/unpaid records, if present, require developer review; none were automatically changed. |

The isolated tests used a temporary local replica set and synthetic records; it was shut down after testing. An earlier standard test run failed before old B20/B21 fixtures were updated for mandatory idempotency; the final standard run passed. The isolated run emitted Mongoose's existing deprecation warning for the `new` option on an order status update.
