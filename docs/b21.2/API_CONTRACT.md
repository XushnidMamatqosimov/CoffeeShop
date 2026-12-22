# B21.2 demo payment API

This contract supersedes the payment confirmation examples in `docs/b21.1/API_CONTRACT.md`. All endpoints require the existing `accessToken` cookie. The current app requires an allowed `Origin` or `Referer` on POST requests. All IDs are MongoDB ObjectId strings. Idempotency keys are required: 8–128 ASCII letters, digits, `_` or `-`; generate a new unpredictable key per logical request and keep it for recovery.

## Combined checkout

`POST /order/checkout`

```json
{
  "idempotencyKey": "checkout_20261222_01",
  "orderType": "DINE_IN",
  "items": [{ "productId": "507f1f77bcf86cd799439011", "variantId": "507f1f77bcf86cd799439012", "itemQuantity": 2 }],
  "payment": { "paymentMethod": "PAYCO" }
}
```

`orderType` is `DINE_IN` or `TAKEAWAY`. Available methods are `CARD`, `PAYCO`, `KAKAO_PAY`; `savedCardId` may be included only for CARD and must belong to the member. `variantId` may be omitted only when the option is unambiguous. No real provider or financial credentials are involved. An ordinary confirmation succeeds without an `outcome` field; `outcome: "SUCCESS"` remains accepted for compatibility. Clients cannot send `paymentStatus` or `paymentAmount`. `outcome: "FAILURE"` is accepted **only** when the server is explicitly started with both `NODE_ENV=test` and `DEMO_PAYMENT_FAILURE_TESTS=true`; never enable this in a real deployment.

Response (other existing fields omitted):

```json
{
  "order": { "_id": "...", "orderType": "DINE_IN", "orderStatus": "PROCESS", "paymentId": "...", "orderTotal": 8, "orderDelivery": 0 },
  "payment": { "_id": "...", "orderId": "...", "paymentMethod": "PAYCO", "paymentStatus": "PAID", "paymentAmount": 8, "paymentCurrency": "USD", "paymentReference": "DEMO-...", "paymentMode": "DEMO", "paidAt": "..." }
}
```

Order creation and payment finalization use separate transactions. If finalization fails after order creation, the error contains `orderId` when available, and the order remains recoverable. Repeating an identical checkout key and payload returns its existing result; reusing it with a conflicting payload returns 409. Price changes return 409 with `currentTotal` and `orderId` when available; use the separate payment endpoint with a new attempt key and explicit `confirmedTotal` to accept the current amount.

## Separate order creation, confirmation, retry and recovery

- `POST /order/create`: `{ "idempotencyKey":"checkout_20261222_02", "orderType":"TAKEAWAY", "items":[...] }` → `{ "order": ... }`. Missing key and the older array-only body are rejected. Same member/key/payload returns the same order; conflicting payload returns 409.
- `POST /order/:orderId/payment`: `{ "idempotencyKey":"payment_20261222_01", "paymentMethod":"KAKAO_PAY" }` → `{ "order": ..., "payment": ... }`. The backend loads the stored order and recalculates product prices; no submitted total or status is trusted. A changed total returns 409 with `currentTotal`; send a new attempt with `"confirmedTotal": <exact currentTotal>` to explicitly accept it. A failed demo attempt remains on the same order and can be retried with a new key and another method. New attempts for paid, finished, canceled, refunded or unresolved pending orders are rejected.
- `GET /order/:orderId/payment` → `{ "order": ..., "payment": ... }`, with `payment: null` if no attempt exists. It is owner-scoped and supports recovery after a lost response. Repeating the exact payment request with the same key returns its existing result. A matching persisted PENDING demo attempt can be finalized with the same key if its amount is unchanged. Unknown legacy pending attempts or changed pending amounts fail closed for reconciliation.
- `GET /order/getAll` retains `{ "ordersList": [...] }`; orders include their linked `payments` array. Saved demo card endpoints are unchanged; see `docs/b21/API_CONTRACT.md`.

Errors: 400 invalid input/unavailable option or a test failure request outside the enabled test environment; 401 missing/invalid authentication; 403 inactive member or rejected Origin/Referer; 404 missing/non-owned order or saved card; 409 conflicting key, paid/invalid retry state, price confirmation required or pending reconciliation; 500 unexpected database/transaction failure. App-level origin errors may be plain text; controller errors are JSON. A transaction-capable MongoDB deployment is required.

## State and stock rules

A new order is `PAUSE` with no attempt. The shared simulator creates `PENDING` within the finalization transaction; normal attempts commit as `PAID`/`PROCESS` or, in enabled tests, `FAILED`/`PAUSE`. Only a paid confirmation can move a pending order to PROCESS. Success decrements the product's shared pool or chosen legacy variant stock, awards the existing active USER point, sets the reference and `paidAt`, and changes order status in one transaction. Retries and replay do not deduct or award twice. `PROCESS → FINISH` requires a linked PAID payment; `PAUSE → DELETE` is blocked for PAID/PENDING payment. There is no pre-payment stock reservation or post-processing cancellation/refund policy.

Order IDs and new payment-attempt IDs are deterministic and member-scoped, protected by MongoDB's existing `_id` uniqueness; order writes serialize competing attempts. Payment references are derived from the unique attempt ID. Existing B21.1 order-scoped attempt IDs are still recognized for same-order replay/recovery. Because those old records did not retain the original key, reuse of an old B21.1 key on a different order cannot be detected retroactively; review any migration separately. Historical PAID/PAUSE, unknown PENDING or PROCESS/unpaid records are not automatically changed and may need manual reconciliation.
