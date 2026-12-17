# F15.2 integration results

Audit matrix: 32 checks; 20 PASS, 3 FAIL, 3 BLOCKED, 6 SKIPPED. These count grouped audit checks, separately from automated test-runner counts.

Node v26.8.1; npm 11.19.0. Existing CoffeeShop process listens on 5001; static `/css/main.css` returned 200. Existing process was not restarted or authenticated to; its current database connection and dataset were not directly inspected. `server.ts` only listens after initial MongoDB connection succeeds. No configured ports were changed. Frontend port 5002 was not started or tested.

Tests used a freshly created standalone audit-only replica set, data directory under `/private/tmp/coffeeshop-f15-us8YTO`, port 27125, with separate synthetic databases; an ephemeral test-only Express listener served the existing compiled app. Real accounts and application data were not used. Production EJS and static assets were verified from the temporary build. The existing port 27091 was occupied by an unrelated/unverified MongoDB process, and was never used or dropped.

The backend checkout had a pre-existing deleted `src/train.ts`; it was preserved. Build and tests ran from a temporary copy with the installed `node_modules` linked; no backend source, configuration or dependency was changed. Dynamic calls to the existing server were avoided because session middleware saves uninitialized sessions (`src/app.ts:38-47`).

Standard `npm test` (original test copies with opt-in absent): exit 0, 59 tests, 57 passed, 0 failed, 2 skipped. `admin.test.cjs` and `security.test.cjs` use model mocks; the two engagement suites are deliberately skipped unless `B18_ISOLATED_TEST=true`. They are not live database evidence.

Opt-in engagement run: temporary test copies only were changed from port 27091 / replica set b18isolated to 27125 / f15isolated; assertions unchanged. Combined run exit 1: 10 tests, 9 pass, 0 fail, 1 cancelled (recovery timeout 60000 ms). The recovery suite independently timed out again at 60000 ms (exit 1). With only its temporary-copy timeout increased to 180000 ms, it passed (1 test, exit 0, 89608 ms). The concurrency suite and its eight subtests passed in the combined run. These timeouts remain real limitations and were not hidden by the successful retry.

Confirmed FAIL: PRODUCT-02 (empty lists), ORDER-04 (repeated payment increments points), PRICE-01 (basket displays rounded decimals). See BACKEND_BUG_REPORT.md for evidence and proposed corrections. Mongoose emitted `new` option deprecation warnings during updates. Typecheck and build emitted no compiler warnings.

Readiness: **not ready** for unrestricted next-stage frontend functional testing until the identified discrepancies are assessed and the 60-second recovery test timeout is understood. Targeted frontend testing may still proceed with these limitations known. See API_TEST_MATRIX.md for scope, DATABASE_REPORT.md for isolation, and the other reports for contracts and details.
