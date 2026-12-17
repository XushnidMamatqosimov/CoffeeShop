import "multer";
import { Request, Response } from "express";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { T } from "../libs/types/common";
import { AdminRequest, UserRequest } from "../libs/types/member";
import ProductService from "../model/Product.service";
import { ProductInput, ProductInquiry } from "../libs/types/product";
import { ProductCollection } from "../libs/enums/productEnum";
import { Types } from "mongoose";
import { invalidInput } from "../libs/utils/member";

const productService = new ProductService();

const productController: T = {};

function requestMemberId(req: UserRequest): Types.ObjectId | null {
  if (!req.member) return null;
  const id = req.member._id;
  if (id instanceof Types.ObjectId) return id;
  if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
  return new Types.ObjectId(id);
}

function requestProductId(id: unknown): string {
  if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw invalidInput();
  return id;
}

// ** SPA ** //
productController.getProducts = async (req: UserRequest, res: Response) => {
  try {
    console.log("getProducts");
    const { order, limit, page, productCollection, search } = req.query;
    const inquiry: ProductInquiry = {
      order: String(order),
      limit: Number(limit),
      page: Number(page),
    }
    if (productCollection) {
      inquiry.productCollection = productCollection as ProductCollection;
    }
    if (search) {
      inquiry.search = String(search);
    }
    console.log("serviga jonayabdi");
    const memberId = requestMemberId(req);
    if (memberId) await productService.requireEligibleMember(memberId);
    const products = await productService.getProducts(inquiry, memberId);
    res.set("Cache-Control", "private, no-store");
    console.log("servicedan qaytdi");

    res.status(HttpCode.OK).json({ products });
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

productController.getProduct = async (req: UserRequest, res: Response) => {
  try {
    console.log("getProduct");
    const productId = requestProductId(req.params.productId);
    const result = await productService.getProduct(requestMemberId(req), productId);
    res.set("Cache-Control", "private, no-store");

    res.status(HttpCode.OK).json({ result });
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
}

productController.likeProduct = async (req: UserRequest, res: Response) => {
  try {
    const productId = requestProductId(req.params.productId);
    const memberId = requestMemberId(req);
    if (!memberId) throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
    const result = await productService.likeProduct(memberId, productId);
    res.set("Cache-Control", "private, no-store").status(HttpCode.OK).json({ result });
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

productController.unlikeProduct = async (req: UserRequest, res: Response) => {
  try {
    const productId = requestProductId(req.params.productId);
    const memberId = requestMemberId(req);
    if (!memberId) throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED);
    const result = await productService.unlikeProduct(memberId, productId);
    res.set("Cache-Control", "private, no-store").status(HttpCode.OK).json({ result });
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

// ** SSR ** //
productController.getAllProducts = async (req: AdminRequest, res: Response) => {
  try {
    console.log("GetAllProduts method from productController");
    const data = await productService.getAllProducts();
    res.render("products", { data: data });
  } catch (err) {
    console.log("Error: ", err);
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

productController.createNewProduct = async (req: AdminRequest, res: Response) => {
  try {
    console.log("BODY:", req.body);
    console.log("FILES:", req.files);
    console.log("create Prodoct method from productController");
    console.log(req.files)


    // reqning bodysida kelgan imglar arraydan bittalab ovolinayabdi
    const newProduct = { ...req.body };
    newProduct.productImages = req.files?.map((ele) => ele.path) || [];

    // Schema chaqirilayabdi
    const created = await productService.createNewProduct(newProduct);
    if (req.accepts(["json", "html"]) === "json") { res.status(HttpCode.CREATED).json({ data: created }); return; }

    // FrontEnd uchun send bolayabdi
    res.send(
      `<script> alert("Product Successfully created"); window.location.replace('/admin/product/all')</script>`
    );
  } catch (err) {
    console.log("Error: ", err);
    const message = err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG;
    if (req.accepts(["json", "html"]) === "json") { res.status(err instanceof Errors ? err.code : 500).json({ message }); return; }
    res.send(
      `<script> alert("${message}"); window.location.replace('/admin/product/all')</script>`
    );

  }
};

productController.updateProduct = async (req: Request, res: Response) => {
  try {
    console.log("GetAllProduts method from productController");
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    // servidedan kelayabdi;
    const body = { ...req.body };
    if (Array.isArray(req.files) && req.files.length) body.productImages = req.files.map(file => file.path);
    const updatedProduct = await productService.updateProduct(id, body);

    res.status(HttpCode.OK).json({ data: updatedProduct });
  } catch (err) {
    console.log("Error: ", err);
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
};

export default productController;
