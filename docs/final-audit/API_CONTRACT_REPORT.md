# API contract inventory

Source: `src/router.ts`, controllers in `src/controller/`, services in `src/model/`; frontend services under `CoffeeShop-react/src/app/service/`. Statuses below are successful responses; error outcomes differ.

| Method and route | Controller → backend service | Input | Success | Frontend |
| --- | --- | --- | --- | --- |
| GET /member/coffeeshop | getCoffeeShop → getCoffeeShop | none | 200 member object | MemberService.getCoffeeShop |
| POST /member/signup | signup → signup | memberNick, memberPhone, memberPassword; optional profile | 201 {member, accessToken}, cookie | MemberService.signup |
| POST /member/login | login → login | memberNick, memberPassword | 200 {member, accessToken}, cookie | MemberService.login |
| POST /member/logout | logout | auth cookie | 200 {logout} | MemberService.logout |
| GET /member/detail | getMemberDetails → getMemberDetails | auth cookie | 200 member object | no matching frontend service method |
| POST /member/update | updateMember → updateMember | auth cookie; multipart memberImage, profile fields | 200 member object | MemberService.updateMember |
| GET /member/top-users | getTopUsers → GetTopUsers | none | 200 member array | MemberService.getTopUsers |
| GET /product/all | getProducts → getProducts | page, limit, order, productCollection?, search?; optional cookie | 200 {products}; no results 404 | ProductService.getProducts |
| GET /product/:productId | getProduct → getProduct | productId; optional cookie | 200 {result} | ProductService.getProduct |
| POST /product/:productId/like | likeProduct → likeProduct | auth cookie, productId | 200 {result:{productId,productLikes,isLiked}} | no matching frontend service method |
| DELETE /product/:productId/like | unlikeProduct → unlikeProduct | auth cookie, productId | 200 same result wrapper | no matching frontend service method |
| POST /order/create | createOrder → createOrder | auth cookie; array of {itemQuantity,itemPrice,productId} | 201 {order} | OrderService.createOrder |
| GET /order/getAll | getMyOrders → getMyOrders | auth cookie; page, limit, orderStatus | 200 {ordersList} | OrderService.getMyOrders |
| POST /order/update | updateOrder → updateOrder | auth cookie; {orderId,orderStatus} | 200 {updatedOrder} | OrderService.updateOrder |

The frontend base URL comes from REACT_APP_API_URL; product detail and authenticated member/order calls use credentials. Product list does not set `withCredentials` (`ProductService.ts:17`): in a cross-origin deployment its optional auth cookie will not be sent, so server-side `isLiked` personalization is absent. Source inspection, not browser-verified. Backend has like routes, but no frontend like methods were found. Empty list returns 404 even though the frontend expects an array; see PRODUCT-02.

Admin routes: GET /admin, GET/POST /admin/login, GET/POST /admin/signup, GET /admin/logout, GET /admin/check-me; protected GET /admin/product/all, POST /admin/product/create (`productImages` array max 5), POST /admin/product/:id, GET /admin/user/all, POST /admin/user/edit. These render EJS, return redirects/scripts or `{data}` / `{user}`, rather than customer API wrappers. No matching React service is required.
