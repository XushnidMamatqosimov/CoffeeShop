# Engagement verification results

All write tests below used synthetic data on the verified temporary `127.0.0.1:27091` replica set and dedicated `b18_isolated_*` databases. The temporary server was shut down after testing. No engagement writes were issued against the configured application database.

| Check | Result | Evidence and limits |
|---|---|---|
| TypeScript typecheck | PASS | `npm run typecheck` |
| Production build | PASS | `npm run build` |
| Standard test suite | PASS | `npm test`: 68 passed, 3 skipped, 0 failed. The three skipped tests require the opt-in isolated replica set and were run separately below. |
| New product counters | PASS | Schema validation test confirmed both default to zero. |
| Guest response and legacy missing counters | PASS | Mocked list/detail tests check zero representation, guest `isLiked: false`, and no database mutation. Invalid counters are rejected. |
| Unique view; repeated and independent views | PASS | Isolated suite: 20 concurrent requests for one member produced one view, then 20 other members produced 20 more; counters matched records. |
| Product list retrieval | PASS | Isolated list requests ordered by views, creation time and price left view records and counters unchanged. |
| Like, unlike, duplicates, independent users | PASS | Isolated suite checked repeated and concurrent like/unlike operations, independent members and matching nonnegative counters. Likes left views unchanged. |
| Rapid opposing operations and rollback | PASS | Concurrent opposing operations preserved record/counter consistency; injected failures rolled back record creation/deletion. |
| Authentication and API wrappers | PASS | Isolated router-level HTTP tests covered guest/invalid-token rejection for mutations, spoofed member input, authenticated and guest personalization, and list/detail responses. A subsequent full-app test passed for allowed, absent and untrusted origins; guest and authenticated likes; authenticated detail; and the HttpOnly cookie after the concurrent middleware changes. |
| Variant changes | PASS at backend contract level | Views are keyed by member and parent product, not variant; repeated detail requests did not add views. No React interaction was tested. |
| Counter recovery and reconnect | PASS | Isolated recovery suite passed after increasing its timeout to 240 seconds. Its first two runs timed out at the former 60-second limit while the local replica set was slow. |
| Process restart | PASS | A synthetic like survived stopping and starting a separate isolated full Express-app server process and remained in MongoDB. |
| Configured database audit | PASS, read-only | Nine products; one missing likes counter, no view records, no likes collection and missing compound unique indexes. See AUDIT_REPORT.md. |
| Configured database transaction support | PARTIAL | A read-only snapshot transaction succeeded; live write-transaction permissions were not tested. |
| Running port 5001 | PASS, limited | Guest GET returned 200. The already-running process may not reflect the just-built code. Its session middleware may have saved an anonymous session. |
| Production engagement activation | BLOCKED | Required unique indexes are absent and one counter requires an approved repair; no migration or gate change was performed. |

The first combined isolated run reported one cancelled recovery test due to its 60-second timeout; the main suite passed. The recovery test timed out once more when run alone at that limit, then passed with the longer allowance. The separate server-restart test also passed. These results do not imply that the live deployment is ready for engagement writes.
