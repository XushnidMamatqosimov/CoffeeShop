# Confirmed discrepancies and recommendations

## PRODUCT-02 — empty product results incompatible with frontend

- Endpoint: GET `/product/all`; `src/model/Product.service.ts:98`, `src/controller/product.controller.ts:47-54`, frontend `src/app/service/ProductService.ts:12-21` and `productsPage/Products.tsx`.
- Expected by current frontend: HTTP 200 with `{products: []}` for no matches, so the empty state can be rendered. Actual isolated request with nonmatching synthetic search: HTTP 404. Axios rejects the response, so the frontend does not receive an empty array and may retain an earlier list.
- Minimal recommended correction: coordinate the contract and return an empty products array for successful empty searches, or deliberately handle 404 as empty in the client. No code changed in this audit.

## ORDER-04 — repeated PROCESS awards duplicate member points

- Endpoint POST `/order/update`; `src/model/Order.service.ts:77-95`.
- Expected: one award for a successful transition into PROCESS. Actual: after a synthetic order was PROCESS, repeating PROCESS returned 200 and increased points from 2 to 3. A DELETE → PROCESS transition was also accepted. The update does not filter on the previous status.
- Minimal recommended correction: validate allowed previous/new statuses and make the state transition and point award atomic and idempotent. Preserve the existing lifecycle and point rule.

## PRICE-01 — fractional totals display differently from order total

- Affected frontend `src/app/components/headers/Basket.tsx:25-27`; backend `src/model/Order.service.ts:25-33`; POST `/order/create`.
- Expected: displayed total agrees with the order amount. Actual calculations: subtotal 99.99 + delivery 5 gives backend 104.99, while basket `.toFixed(1)` gives 105.0; subtotal 100.01 displays 100.0 while backend stores 100.01. Source-equivalent JavaScript was executed; live DOM was not checked.
- Minimal recommended correction: agree on decimal precision and display the same monetary amount as the backend; assess decimal-safe arithmetic separately.

## Additional source observation

Product list requests do not include `withCredentials`, unlike product detail. In a cross-origin configuration, personalized list `isLiked` values therefore cannot use the authentication cookie. Browser behavior was not exercised; verify credentials policy before changing it. Existing engagement migration readiness, indexes and transaction support were not inspected against the developer's database.
