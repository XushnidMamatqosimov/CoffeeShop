# API and integration test matrix

Audit matrix: 32 checks; 20 PASS, 3 FAIL, 3 BLOCKED, 6 SKIPPED. These count grouped audit checks, separately from automated test-runner counts.

Each row is one grouped check with multiple assertions, not an individual HTTP request. PASS means the named assertions ran, not that every possible input was covered. Findings are tied to these IDs in BACKEND_BUG_REPORT.md.

| ID | Result | Scope | Evidence |
| --- | --- | --- | --- |
| ENV-01 | PASS | isolated replica-set database and Express application | Connected to audit-only replica set and temporary Express listener |
| ADMIN-01 | PASS | public EJS admin pages and static CSS | Assertions passed |
| ADMIN-02 | PASS | synthetic admin signup and login | Assertions passed |
| MEM-01 | PASS | synthetic registration, default type/status/points | Assertions passed |
| MEM-02 | PASS | duplicate nickname and phone and required input | Assertions passed |
| MEM-03 | PASS | login, member detail, and logout | Assertions passed |
| MEM-04 | PASS | multipart profile update and static PNG retrieval | Assertions passed |
| MEM-05 | PASS | coffee shop and empty top users | Assertions passed |
| ADMIN-03 | PASS | protected admin pages and product upload | Assertions passed |
| PRODUCT-01 | PASS | active product list, search, filtering, sorting and pagination | Assertions passed |
| PRODUCT-02 | FAIL | empty product list uses frontend-compatible products array | expected HTTP 200 with {products: []}, got 404  404 !== 200  |
| PRODUCT-03 | PASS | anonymous detail and missing product | Assertions passed |
| ENG-01 | PASS | unique member views and persistence | Assertions passed |
| ENG-02 | PASS | like, unlike, repeat and member-specific persistence | Assertions passed |
| ORDER-01 | PASS | representative order totals and delivery | Assertions passed |
| ORDER-02 | PASS | multi-item order and aggregate retrieval | Assertions passed |
| ORDER-03 | PASS | demo payment, completion, cancellation and points | Assertions passed |
| ORDER-04 | FAIL | repeat PROCESS transition does not award duplicate points | points increased from 2 to 3 on repeated PROCESS  3 !== 2  |
| ADMIN-04 | PASS | pause product removes it from customer list | Assertions passed |
| ADMIN-05 | PASS | admin member status update and logout | Assertions passed |
| UPLOAD-02 | PASS | JPEG profile upload, replacement and static retrieval | Assertions passed |
| PRODUCT-04 | PASS | multi-record filtering, sort order, and pagination | Assertions passed |
| PRICE-01 | FAIL | basket decimal display agrees with backend | For subtotal 99.99, backend total is 104.99 while basket formatting displays 105.0; for 100.01, 100.01 versus 100.0. Executed source-equivalent JavaScript; browser rendering not exercised. |
| RECOVERY-01 | BLOCKED | recovery suite with original 60-second timeout | Timed out in combined run and independent retry; passed in 89.6 seconds with only the temporary copy timeout increased. |
| ENV-02 | BLOCKED | live developer database engagement indexes and counters | Actual developer database was not isolated and was not inspected or modified. |
| ENV-03 | BLOCKED | live server dynamic API and admin EJS | Its session middleware can persist sessions to the unisolated database; equivalent routes ran on the isolated compiled-app listener. |
| COV-01 | SKIPPED | top-user sorting with multiple nonzero point values | One synthetic user with nonzero points was tested; sort and limit were source-inspected. |
| COV-02 | SKIPPED | productViews sorting across multiple nonzero counters | Views sorting was queried but not distinguished with multiple nonzero values. |
| COV-03 | SKIPPED | order pagination and PROCESS listing | Aggregated PAUSE and FINISH results were checked, not multi-page order listings or a PROCESS list. |
| COV-04 | SKIPPED | decimal line-item combinations | Boundary subtotal cases were executed, not combinations such as 0.1 multiplied by 3. |
| COV-05 | SKIPPED | browser rendering and cross-origin credentials | API calls, files, and source-equivalent formatting were checked without a browser. |
| COV-06 | SKIPPED | unsupported image formats | Synthetic PNG and JPEG were tested; uploader type rejection was not exercised. |

Other unexecuted scenarios include user detail after logout with cookie cleared and restarting the actual running app. Source inspection of valid enum/index/lookup definitions is not a live database migration or index audit of the developer database.

Standard `npm test` (original test copies with opt-in absent): exit 0, 59 tests, 57 passed, 0 failed, 2 skipped. `admin.test.cjs` and `security.test.cjs` use model mocks; the two engagement suites are deliberately skipped unless `B18_ISOLATED_TEST=true`. They are not live database evidence.

Opt-in engagement run: temporary test copies only were changed from port 27091 / replica set b18isolated to 27125 / f15isolated; assertions unchanged. Combined run exit 1: 10 tests, 9 pass, 0 fail, 1 cancelled (recovery timeout 60000 ms). The recovery suite independently timed out again at 60000 ms (exit 1). With only its temporary-copy timeout increased to 180000 ms, it passed (1 test, exit 0, 89608 ms). The concurrency suite and its eight subtests passed in the combined run. These timeouts remain real limitations and were not hidden by the successful retry.
