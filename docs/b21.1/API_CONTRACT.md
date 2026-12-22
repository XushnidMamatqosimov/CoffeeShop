# B21.1 checkout and payment contract

All endpoints require the existing authentication cookie. The current app also requires an allowed `Origin` or `Referer` on POST requests. Keys are required, 8–128 ASCII letters, digits, `_` or `-`; use a new unpredictable key for each logical checkout or payment attempt, and persist it on the client until its outcome is known.

## Combined checkout

`POST /order/checkout`

```json
{
  "idempotencyKey": "checkout_20261222_01",
  "orderType": "DINE_IN",
  "items": [{ "productId": "507f1f77bcf86cd799439011", "variantId": "507f1f77bcf86cd799439012", "itemQuantity": 2 }],
  "payment": { "paymentMethod": "CARD", "outcome": "SUCCESS", "savedCardId": "507f1f77bcf86cd799439013" }
}
```

`orderType` is `DINE_IN` or `TAKEAWAY`; `variantId` is optional only when product selection is unambiguous. `savedCardId` is optional and only valid for CARD. Methods: CARD, PAYCO, KAKAO_PAY; demo outcomes: SUCCESS, FAILURE. The response is:

```json
{
  "order": { "_id": "...", "orderStatus": "PROCESS", "orderType": "DINE_IN", "orderTotal": 8, "orderDelivery": 0, "paymentId": "..." },
  "payment": { "_id": "...", "orderId": "...", "paymentMethod": "CARD", "paymentStatus": "PAID", "paymentAmount": 8, "paymentCurrency": "USD", "paymentReference": "DEMO-...", "paymentMode": "DEMO", "paidAt": "..." }
}
```

Other existing fields remain. Repeating the same key and payload returns the existing order/payment; a conflicting payload produces 409. The order is created in one transaction and payment finalization in another; if the latter fails, the pending order remains recoverable. An error after order creation includes `orderId` when available. A checkout failure due to changed price returns 409, `currentTotal`, and `orderId`; explicitly accept it using the separate payment endpoint below with a new attempt key and `confirmedTotal`. No client-provided price is trusted.

## Separate creation, retry, recovery

- `POST /order/create`: `{ "idempotencyKey":"checkout_20261222_02", "orderType":"TAKEAWAY", "items":[...] }` returns the existing `{ "order": ... }` wrapper. The idempotency key is mandatory; the previous array-only or keyless request must be updated. Reusing a key with a different order payload returns 409.
- `POST /order/:orderId/payment`: `{ "idempotencyKey":"attempt_20261222_01", "paymentMethod":"PAYCO", "outcome":"FAILURE" }` returns `{ "order": ..., "payment": ... }`. The first call can pay a pending order; retry a failed attempt using a **new** attempt key, possibly another method. Repeating the same attempt key with the same payload returns that attempt without charging or deducting again. Reusing it with a conflicting payload returns 409. A new attempt on a paid, finished, canceled, refunded or unresolved pending order is rejected. Existing B21 failed attempts remain stored.
- The server rechecks availability and prices on every new attempt. If the total changed, it returns 409 with `currentTotal`; explicitly accepting that exact amount via `"confirmedTotal": 10.0` allows the attempt. For a combined checkout price error use the returned order ID and the separate endpoint. Changes to price snapshots and total happen transactionally with finalization.
- `GET /order/:orderId/payment` returns `{ "order": ..., "payment": ... }`, with `payment: null` before any attempt. This is owner-scoped. It allows recovery after a lost response. The same key can safely resolve a matching stored PENDING demo attempt when its amount is unchanged; unrecognized legacy pending attempts or pending attempts with mismatched amounts fail closed and require reconciliation.

A 400 indicates invalid input or an unavailable option; 401 missing/invalid credentials; 403 ineligible user or app-level origin rejection; 404 missing/non-owned order or card; 409 conflicting key, price confirmation required, already-finalized or unresolved attempt; and 500 unexpected failure or unsupported transactions. Payment is always simulated. Do not send real card data; saved demo card endpoints remain as in `docs/b21/API_CONTRACT.md`.

## State transitions and inventory

- Order creation: PAUSE, no payment yet. During finalization, PENDING is created inside the transaction; ordinary new attempts commit as PAID or FAILED, not as a visible intermediate record.
- Failed: order remains PAUSE; payment FAILED; no stock or point change. New attempt keys may retry the same order.
- Successful: payment PAID, order PROCESS, product stock deducted exactly once and one point awarded to an active USER according to the existing rule, all within one MongoDB transaction. No stock is reserved before payment. Shared-stock products reduce the product pool; legacy per-variant stock reduces both the chosen variant and its aggregate product count.
- PROCESS → FINISH requires the linked payment to be PAID. PAUSE → DELETE is allowed only when no PAID or PENDING payment is linked. Manual PAUSE → PROCESS is rejected. No cancellation or restoration path after PROCESS is introduced.

The system checks stock and price again at payment; concurrent payment attempts are serialized by an order write. Idempotency uses deterministic, member-scoped order IDs and order-scoped payment attempt IDs protected by MongoDB's existing `_id` uniqueness; no new database index or migration is applied. A 96-bit ID collision is checked against stored ownership/fingerprint and fails closed.

Legacy B21 orders already marked PAID while still PAUSE are not automatically moved or charged again: they require a developer-reviewed reconciliation because previous stock and points effects cannot safely be inferred. Historical orders without payments remain readable, but unpaid PROCESS orders cannot be newly finished under the corrected rule. No existing documents are modified by deployment alone.
