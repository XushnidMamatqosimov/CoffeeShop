# B21.1 implementation

Extended existing order/payment services, schemas, enums, controllers and routes; preserved saved demo cards and parent product variants. Added a combined checkout route, member-scoped idempotent order creation, order-scoped idempotent payment attempts, retry after failure, price revalidation, matching PENDING recovery, and owner-scoped status retrieval. Paid finalization atomically changes payment/order status, decrements shared or variant stock and applies the existing user-points rule. Admin status controls no longer offer manual processing; completion requires a paid linked payment.

The existing B21 code only checked inventory; B21.1's requested stock update now deducts on successful payment, without reservation or a post-processing cancellation policy. No historical inventory is rewritten. Historical PAID/PAUSE or PROCESS/unpaid orders must be reviewed rather than guessed. No data or index migration is performed automatically. Transactions require a replica set or sharded deployment; unsupported deployments return an error rather than a partial payment.

The frontend is unchanged and must adopt the required checkout and attempt keys, order-plus-payment response, price-change confirmation and recovery behavior documented in API_CONTRACT.md.
