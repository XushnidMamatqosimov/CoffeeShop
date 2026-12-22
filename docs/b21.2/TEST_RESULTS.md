# B21.2 verification

| Check | Result | Evidence / limitation |
|---|---|---|
| Typecheck / production build | PASS | `npm run typecheck`, `npm run build`. |
| Standard automated suite | PASS | `npm test`: 73 passed, 5 skipped, 0 failed. The skipped database suites require explicit isolated replica sets. |
| Normal demo behavior and test-only failures | PASS | Unit tests check omitted outcome and reject failure injection unless both test-only environment settings are enabled. Supplying paymentStatus is rejected. |
| PAYCO / Kakao Pay / CARD | PASS | Isolated synthetic tests exercised successful and failed outcomes for all three methods, including successful requests with no outcome field. |
| Retry and state | PASS | Isolated test checked failed PAYCO → successful Kakao Pay on the same order, PAUSE/FAILED and PROCESS/PAID, and paid PROCESS → FINISH. |
| Duplicate protection | PASS | Isolated tests checked concurrent duplicate checkout and confirmation, conflicting keys, same member key on another order, and already-paid rejection. |
| Stock, points and rollback | PASS | Isolated replica-set test checked shared and legacy variant stock, one point on success, no deduction on failure, and rollback on injected inventory error. |
| Ownership / saved cards | PASS | Isolated tests checked non-owned orders/cards, card creation, listing, default and removal. Unit tests rejected full card-number and CVC fields before writes. |
| Price and recovery | PASS, limited | Isolated tests checked backend total, 409/currentTotal, explicit price acceptance, a synthetic PENDING recovery, repeated requests and database reconnect. An actual server-process crash during payment was not injected. |
| Admin | PASS, limited | EJS template rendered Kakao Pay, payment status, amount and reference with synthetic data. Browser visual and complete admin HTTP filtering were not tested. |
| Production MongoDB | NOT VERIFIED | Tests used a separate local replica set. The configured production-like database was not modified; current production write-transaction permissions were not tested. |
| Legacy data | BLOCKED pending review | Existing inconsistent B21 records and cross-order reuse of old B21.1 order-scoped keys cannot be reconciled automatically without a separately reviewed migration. |

The isolated test emitted the existing Mongoose warning about the `new` option on order status updates. No live provider or real financial data was used.
