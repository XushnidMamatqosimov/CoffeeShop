# Likes and views report

ENG-01/02 PASS using two synthetic accounts: anonymous product detail left views at zero; repeated views from one account created one view, and a second account created the second; persisted productViews equalled two records. Repeated likes/unlikes were idempotent in the exercised sequence and persisted like count matched records. Existing opt-in suite additionally exercised unique indexes, concurrent likes/views, rollback, HTTP authentication and personalization; see test-run results.

`src/schema/Viwe.model.ts` retains its original spelling; `Like.model.ts` and `Viwe.model.ts` define compound unique indexes with auto-indexing off. `Product.service.ts:114-135` requires explicit readiness and transactions. Existing server database indexes/readiness were not checked.

Standard `npm test` (original test copies with opt-in absent): exit 0, 59 tests, 57 passed, 0 failed, 2 skipped. `admin.test.cjs` and `security.test.cjs` use model mocks; the two engagement suites are deliberately skipped unless `B18_ISOLATED_TEST=true`. They are not live database evidence.

Opt-in engagement run: temporary test copies only were changed from port 27091 / replica set b18isolated to 27125 / f15isolated; assertions unchanged. Combined run exit 1: 10 tests, 9 pass, 0 fail, 1 cancelled (recovery timeout 60000 ms). The recovery suite independently timed out again at 60000 ms (exit 1). With only its temporary-copy timeout increased to 180000 ms, it passed (1 test, exit 0, 89608 ms). The concurrency suite and its eight subtests passed in the combined run. These timeouts remain real limitations and were not hidden by the successful retry.
