import express, {Request, Response} from "express";
const router = express.Router();
import memberController  from "./controller/memeber.controller";
import uploader from "./libs/utils/uploader";
import productController from "./controller/product.controller";
import orderController from "./controller/order.controller";
import paymentController from "./controller/payment.controller";

/** Member **/
router.get("/member/coffeeshop", memberController.getCoffeeShop);
router.post("/member/login", memberController.login);
router.post("/member/signup", memberController.signup);
router.post("/member/logout", 
    memberController.verifyAuth,
    memberController.logout);
router.get("/member/detail", 
    memberController.verifyAuth, 
    memberController.getMemberDetails);
router.post("/member/update", 
    memberController.verifyAuth, 
    uploader("members").single("memberImage"), 
    memberController.updateMember);
router.get("/member/top-users", memberController.getTopUsers);

/** Product **/
router.get("/product/all", memberController.retrieveAuth, productController.getProducts);
router.get("/product/:productId", memberController.retrieveAuth, productController.getProduct)
router.post("/product/:productId/like", memberController.verifyAuth, productController.likeProduct);
router.delete("/product/:productId/like", memberController.verifyAuth, productController.unlikeProduct);

/** Order **/
router.post("/order/checkout", memberController.verifyAuth, orderController.checkout);
router.post("/order/create", 
    memberController.verifyAuth,   // Middleware/ authentication
    orderController.createOrder);
router.get("/order/getAll", 
    memberController.verifyAuth,  // Middleware/ authentication
    orderController.getMyOrders);
router.post("/order/update", 
    memberController.verifyAuth, 
    orderController.updateOrder);

/** Demo payments and member-owned demo cards **/
router.post("/order/:orderId/payment", memberController.verifyAuth, paymentController.confirm);
router.get("/order/:orderId/payment", memberController.verifyAuth, paymentController.get);
router.get("/payment/cards", memberController.verifyAuth, paymentController.list);
router.post("/payment/cards", memberController.verifyAuth, paymentController.save);
router.post("/payment/cards/:cardId/default", memberController.verifyAuth, paymentController.setDefault);
router.delete("/payment/cards/:cardId", memberController.verifyAuth, paymentController.remove);

// DI - dependency injection uchun Bean yasab Savatchaga joylash
export default router;