# B21 demo payments

All endpoints require the existing `accessToken` cookie and the application's applicable allowed Origin/Referer. IDs below are MongoDB ObjectId strings. Responses use JSON; validation failures return 400, unauthenticated requests 401 (or 403 when rejected by the origin middleware), inactive members 403, missing or non-owned resources 404, and unexpected/transaction failures 500. The deployment must support MongoDB transactions.

1. Create an order with the existing `POST /order/create` contract: `{ "orderType": "DINE_IN", "items": [{ "productId": "...", "variantId": "...", "itemQuantity": 2 }] }`. Its `{ "order": ... }` response contains the server-calculated total. Use `TAKEAWAY` for takeaway. Existing order status and points behavior is unchanged.
2. Confirm a demo payment with `POST /order/:orderId/payment`:

```json
{ "paymentMethod": "CARD", "outcome": "SUCCESS", "savedCardId": "507f1f77bcf86cd799439011" }
```

Methods are `CARD`, `PAYCO`, `KAKAO_PAY`; outcome is `SUCCESS` or `FAILURE`. `savedCardId` is optional and valid only for CARD; if supplied it must belong to the authenticated member. No actual card credentials or client-supplied payment amount are accepted. The response is `{ "payment": { "_id": "...", "memberId": "...", "orderId": "...", "paymentMethod": "CARD", "paymentStatus": "PAID", "paymentAmount": 7.25, "paymentCurrency": "USD", "paymentReference": "DEMO-...", "paymentMode": "DEMO", "paidAt": "...", "createdAt": "...", "updatedAt": "..." } }`. A failed simulation returns `FAILED` and no `paidAt`. `PENDING` and `REFUNDED` are recognized statuses; no refund operation is implemented. The existing order remains in its prior order status.

The payment amount is read from the stored order total inside the transaction. The first confirmation attaches one immutable payment to the owned pending order. Repeating a confirmation returns that same payment and never creates a second one, even if a different outcome is sent. A failed payment is therefore terminal for that order in this demo; a retry/new attempt would require a separately designed policy. A stored reference with a missing payment fails closed for reconciliation. Confirming payment does not create an order, change its status, or award points.

3. `GET /order/:orderId/payment` returns `{ "payment": ... }` for the owner, or 404 when absent/not owned. Existing `GET /order/getAll` retains `{ "ordersList": [...] }` and adds a `payments` array to each order; historical orders with no payment return an empty array.
4. `POST /payment/cards` accepts only demo metadata, e.g. `{ "cardholderName":"Demo User", "cardBrand":"VISA", "cardLast4":"4242", "expiryMonth":12, "expiryYear":2030 }`, and returns `{ "card": { "_id":"...", "cardholderName":"Demo User", "cardBrand":"VISA", "cardLast4":"4242", "expiryMonth":12, "expiryYear":2030, "isDefault":false, "createdAt":"...", "updatedAt":"..." } }`. Supported brands are VISA, MASTERCARD, AMEX, DISCOVER. Full card numbers, CVC, extra fields and client-provided tokens are rejected. A server-generated synthetic token is stored but not returned.
5. `GET /payment/cards` returns `{ "cards": [...] }`; `POST /payment/cards/:cardId/default` returns the updated `{ "cards": [...] }`; `DELETE /payment/cards/:cardId` returns `{ "removed": true }`. All card operations are member-scoped. Deleting a default clears the default; deleting a non-default preserves the existing default. Default selection and removal use transactions.

Admin `/admin/order/all` supports the existing `status` and `type` parameters plus `method` and `paymentStatus`. Historical orders display payment not recorded. These endpoints are simulations only and are not a real payment integration. The React frontend has not been changed; it must collect only the listed safe demo metadata and use the above order-then-confirm flow.
