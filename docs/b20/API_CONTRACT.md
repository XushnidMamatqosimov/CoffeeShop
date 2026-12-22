# Order fulfillment API

`POST /order/create` requires the existing authentication and accepts JSON:

```json
{"orderType":"DINE_IN","items":[{"productId":"507f1f77bcf86cd799439011","variantId":"507f1f77bcf86cd799439012","itemQuantity":2}]}
```

`orderType` must be `DINE_IN` or `TAKEAWAY`; `variantId` may be omitted only when selection is unambiguous. Prices are resolved by the server. Both types have zero delivery charge. The existing response wrapper remains `{ "order": { "_id": "…", "orderType": "DINE_IN", "orderDelivery": 0, "orderTotal": 8, "orderStatus": "PAUSE", "memberId": "…" } }`. Existing order history remains `{ "ordersList": [...] }`, with `orderType` on new records and absent on historical records. The old array-only creation body is rejected; the frontend must send the new object. Admin filters use `status` and `type` query parameters together. No historical records or totals are changed.
