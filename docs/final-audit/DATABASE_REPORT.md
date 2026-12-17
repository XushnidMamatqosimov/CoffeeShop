# Database and Mongoose report

Node v26.8.1; npm 11.19.0. Existing CoffeeShop process listens on 5001; static `/css/main.css` returned 200. Existing process was not restarted or authenticated to; its current database connection and dataset were not directly inspected. `server.ts` only listens after initial MongoDB connection succeeds. No configured ports were changed. Frontend port 5002 was not started or tested.

Tests used a freshly created standalone audit-only replica set, data directory under `/private/tmp/coffeeshop-f15-us8YTO`, port 27125, with separate synthetic databases; an ephemeral test-only Express listener served the existing compiled app. Real accounts and application data were not used. Production EJS and static assets were verified from the temporary build. The existing port 27091 was occupied by an unrelated/unverified MongoDB process, and was never used or dropped.

The backend checkout had a pre-existing deleted `src/train.ts`; it was preserved. Build and tests ran from a temporary copy with the installed `node_modules` linked; no backend source, configuration or dependency was changed. Dynamic calls to the existing server were avoided because session middleware saves uninitialized sessions (`src/app.ts:38-47`).

Source inventory (`src/schema`):

| Model/file | Fields and defaults | Indexes and refs |
| --- | --- | --- |
| Member.model.ts | type USER, status ACTIVE, points Number 0; nickname, phone, password required; timestamps | nickname and phone unique sparse; password select false |
| Product.model.ts | status PAUSE; collection, name, numeric price/count required; size NORMAL, volume 1, image array []; safe nonnegative integer views/likes default 0; timestamps | unique name + size + volume |
| Order.model.ts | numeric total and delivery required, status PAUSE, member required; timestamps | memberId references Member |
| OrderItem.model.ts | numeric quantity/price required; orderId/productId refs; timestamps | explicit collection `oderItems` exactly matches `Order.service.ts:58`; original spelling preserved |
| Viwe.model.ts | viewGroup, memberId, viewRefId required; timestamps | unique memberId/viewGroup/viewRefId plus lookup index; autoIndex and autoCreate false |
| Like.model.ts | likeGroup, memberId, likeRefId required; timestamps | unique memberId/likeGroup/likeRefId plus lookup index; autoIndex and autoCreate false |

Enums are defined in `src/libs/enums`: ProductStatus PAUSE, PROSSESS, DELETED; OrderStatus PAUSE, PROCESS, FINISH, DELETE; legacy product collection DESERT remains valid alongside DESSERT; member types USER/COFFEESHOP and statuses ACTIVE/BLOCK/DELETED. `ProductVolume` is numeric. Actual live indexes and historical counters in the developer database were not inspected or modified. The isolated test explicitly created engagement indexes and used a replica set; actual deployment requires `B18_ENGAGEMENT_READY=true`, both unique indexes and transaction-capable MongoDB (`Product.service.ts:114-135`). Runtime flag/index/counter readiness of the existing server remains unverified.
