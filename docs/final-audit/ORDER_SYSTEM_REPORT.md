# Order system report

ORDER-01 PASS: synthetic orders for subtotals 50, 99.99, 100, 100.01 and 150 returned expected delivery values 5, 5, 0, 0, 0 and totals 55, 104.99, 100, 100.01, 150. ORDER-02 PASS: multi-item quantities and historical prices persisted in `oderItems` and appeared with product data; another member had an empty list. ORDER-03 PASS: PAUSE → PROCESS → FINISH, separate PAUSE → DELETE, initial +1 point and unchanged point after finish/cancel; finished retrieval and top-user presence.

ORDER-04 FAIL: subsequent repeated PROCESS request raised points from 2 to 3; transition from DELETE to PROCESS was also accepted. Service does not constrain previous status and unconditionally increments on every PROCESS update (`src/model/Order.service.ts:77-95`).

PRICE-01 FAIL: backend arithmetic returns 104.99 and 100.01, but frontend Basket.tsx:27 formats totals with one decimal, showing 105.0 and 100.0 respectively. Source-equivalent expressions were run; no browser rendering test was claimed. `OrderService` sends client item prices; no server price validation was verified. Product creation and order-item insertion are separate writes in source, so atomic failure recovery was not tested.
