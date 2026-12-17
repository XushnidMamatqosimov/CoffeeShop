import express, { Request, Response } from "express";
const routerAdmin = express.Router();
import coffeeShopController from "./controller/coffeeshop.controller";
import productController from "./controller/product.controller";
import orderController from "./controller/order.controller";
import makeUploader from "./libs/utils/uploader";
import router from "./router";

// CoffeeShop
routerAdmin.get("/", coffeeShopController.goHome);
routerAdmin
    .get("/login", coffeeShopController.goLogin)
    .post("/login", coffeeShopController.processLogin);  
routerAdmin
    .get("/signup", coffeeShopController.goSignUp)
    .post("/signup", 
        makeUploader("member")
        .single("memberImage"), 
    coffeeShopController.processSignup);
    
routerAdmin.get("/logout", coffeeShopController.goLogout);    
routerAdmin.get("/check-me", coffeeShopController.checkAuthSession); 

// Products
routerAdmin.get("/product/all",
     coffeeShopController.verifyCoffeeShop, 
     productController.getAllProducts);
routerAdmin.post("/product/create", 
    coffeeShopController.verifyCoffeeShop,
    makeUploader("products").array("productImages", 5),
    productController.createNewProduct);
routerAdmin.post("/product/:id",
    coffeeShopController.verifyCoffeeShop,
    makeUploader("products").array("productImages", 5),
    productController.updateProduct);

// Orders
routerAdmin.get("/order/all", coffeeShopController.verifyCoffeeShop, orderController.getAdminOrders);
routerAdmin.post("/order/:id", coffeeShopController.verifyCoffeeShop, orderController.updateAdminOrder);

// Users
routerAdmin.get("/user/all", 
    coffeeShopController.verifyCoffeeShop, 
    coffeeShopController.getUsers);
routerAdmin.post("/user/edit",
    coffeeShopController.verifyCoffeeShop,
    coffeeShopController.updateUser
);




// DI - dependency injection uchun Bean yasab Savatchaga joylash
export default routerAdmin;
