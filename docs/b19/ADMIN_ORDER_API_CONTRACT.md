# Admin order API

Both routes use `verifyCoffeeShop` and the existing session:

- `GET /admin/order/all?page=1&status=PAUSE` renders the EJS page, eight orders per page. Status is optional and supports PAUSE, PROCESS, FINISH, DELETE. The page count is the number returned on that page.
- `POST /admin/order/:id` accepts JSON `{ "orderStatus": "PROCESS" }` and returns `{ "order": ... }`. Invalid or stale transitions return an error.

Allowed transitions are PAUSE → PROCESS or DELETE, and PROCESS → FINISH. FINISH and DELETE are terminal. Customer updates use the same transition method and remain scoped to the customer. The PROCESS transition increments the active user member's existing point counter once, in the same transaction as the conditional status update. MongoDB transactions require a replica set or sharded cluster. Admin aggregation joins `oderItems` (the actual schema collection spelling), products, and only the member nickname; historical snapshot fields are preferred, with current product data as a fallback for old records.
