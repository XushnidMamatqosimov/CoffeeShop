import express, { Request, Response } from "express";
const routerAdmin = express.Router();
import coffeeShopController from "./controller/coffeeshop.controller";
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
