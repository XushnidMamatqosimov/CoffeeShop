# Product views and likes API

The existing endpoints and wrappers are unchanged. Product IDs must be 24 hexadecimal characters. The authentication credential is the existing `accessToken` cookie; cross-origin browser requests must send credentials. In the current working tree, the app-level middleware requires an allowed `Origin` or `Referer` on mutations and on product-detail GETs carrying an `accessToken` cookie. A missing or disallowed origin is rejected with HTTP 403 before the route runs; this response is plain text. Configure `ALLOWED_ORIGINS` for production. An optional-auth GET with an invalid token is treated as a guest only after it passes the applicable origin check. Authenticated requests check that the database member is ACTIVE; membership IDs are taken from the validated token, not the request body. The current cookie is HttpOnly and SameSite=Lax, with Secure enabled in production. These app/auth changes appeared concurrently during the audit and were not authored by this task.

## GET /product/all

Example: `/product/all?order=productViews&page=1&limit=12`. The existing `productCollection` and `search` filters are optional. Supply the existing order, page and limit parameters. Active products are returned in the existing wrapper. This endpoint does not record views. Authenticated results include each member's own `isLiked` state; guests always receive false.

```json
{
  "products": [{
    "_id": "507f1f77bcf86cd799439011",
    "productName": "Latte",
    "productViews": 3,
    "productLikes": 2,
    "isLiked": false,
    "productVariants": [],
    "availableSizes": [],
    "availableTypes": []
  }]
}
```

All other existing product fields remain in the response. An empty result currently returns 404. Missing legacy counters are represented as zero in the response without modifying stored records; malformed, negative or unsafe counters fail rather than being presented as valid.

## GET /product/:productId

Authentication is optional. A guest read creates no view. An eligible authenticated member's first detail request records one lifetime view for this parent product; repeats, including requests made after selecting a different variant, do not add another view. A different eligible member adds another view. Successful response:

```json
{
  "result": {
    "_id": "507f1f77bcf86cd799439011",
    "productName": "Latte",
    "productViews": 3,
    "productLikes": 2,
    "isLiked": true
  }
}
```

The illustration omits the other unchanged product fields. A valid authenticated detail request requires the engagement readiness gate and the required database indexes; if the deployment is not ready, it returns 500 rather than recording an unsafe partial view. Guest reads remain available.

## POST and DELETE /product/:productId/like

Both require the cookie, an allowed Origin or Referer, and no request body. POST is idempotent and only likes an available product; DELETE is idempotent and can remove an existing like from a paused or deleted product while its product document exists. The response reflects the completed operation:

```json
{ "result": { "productId": "507f1f77bcf86cd799439011", "productLikes": 2, "isLiked": true } }
```

DELETE returns the same structure with `isLiked: false` and the resulting count. Like actions do not alter views. A 400 indicates an invalid product ID; 401 means missing/invalid credentials on mutations; 403 means a missing/disallowed origin at app level, or an inactive/ineligible member at the product service; 404 means the product is missing or not available for that operation; and 500 indicates an unexpected database, reconciliation or readiness failure. Controller error shape is `{ "code": 400, "message": "Invalid request input" }`; an app-level origin rejection is plain text. Successful product/engagement responses set `Cache-Control: private, no-store`.

The current deployment cannot safely accept authenticated detail or like writes until its documented consistency and index requirements are addressed. See AUDIT_REPORT.md; do not treat the sample numbers above as live data.
