import mongoose, { ClientSession } from "mongoose";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { ProductCollection, ProductSize, ProductStatus, ProductType } from "../libs/enums/productEnum";
import { Product, ProductInquiry } from "../libs/types/product";
import { invalidInput, isRecord } from "../libs/utils/member";
import ProductModel from "../schema/Product.model";
import { T } from "../libs/types/common";
import { Types } from "mongoose";
import ViewService from "./View.service";
import { ViewGroup } from "../libs/enums/viewEnum";
import { LikeGroup } from "../libs/enums/likeEnum";
import { ProductLikeResult } from "../libs/types/like";
import LikeService from "./Like.service";
import MemberModel from "../schema/Member.model";
import { MemberStatus } from "../libs/enums/memberTypeEnum";
import ViewModel from "../schema/Viwe.model";
import LikeModel from "../schema/Like.model";
import { generateOptions, money, optionKey, optionSummary, hasTypes } from "../libs/utils/productOptions";



const productFields = [
  "productStatus", "productCollection", "productName", "productPrice", "productCount",
  "productSize", "productVolume", "productTemperature", "productDesc", "productImages",
] as const;

function inventoryCount(value: unknown): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) throw invalidInput();
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw invalidInput();
  return count;
}
function normalizeProductInput(input: unknown, creating: boolean): Record<string, unknown> {
  if (!isRecord(input) || input.productVariants !== undefined) throw invalidInput();
  const result: Record<string, unknown> = {};
  for (const field of productFields) if (input[field] !== undefined) result[field] = input[field];
  if (input.productTemperature === "BOTH") throw invalidInput();
  const hasCount = Object.prototype.hasOwnProperty.call(input, "productCount");
  const hasAlias = Object.prototype.hasOwnProperty.call(input, "productLeftCount");
  if (creating && !hasCount && !hasAlias) throw invalidInput();
  if (hasCount || hasAlias) {
    const count = inventoryCount(hasCount ? input.productCount : input.productLeftCount);
    if (hasCount && hasAlias && count !== inventoryCount(input.productLeftCount)) throw invalidInput();
    result.productCount = count;
  }
  if (result.productPrice !== undefined) result.productPrice = money(result.productPrice);
  if (creating && result.productPrice === undefined) throw invalidInput();
  if (result.productSize !== undefined && !Object.values(ProductSize).includes(result.productSize as ProductSize)) throw invalidInput();
  if (input.productStatus !== undefined) {
    const status = input.productStatus === "PROCESS" ? ProductStatus.PROSSESS : input.productStatus === "DELETE" ? ProductStatus.DELETED : input.productStatus;
    if (!Object.values(ProductStatus).some(value => value === status)) throw invalidInput();
    result.productStatus = status;
  }
  if (result.productCollection !== undefined && !Object.values(ProductCollection).includes(result.productCollection as ProductCollection)) throw invalidInput();
  if (!Object.keys(result).length && input.availableSizes === undefined) throw invalidInput();
  return result;
}

class ProductService {
  private readonly productModel;
  private viewService;
  private likeService;

  constructor() {
    this.productModel = ProductModel;
    this.viewService = new ViewService();
    this.likeService = new LikeService();
  }

  // SPA //
  public async getProducts(inquiry: ProductInquiry, memberId: Types.ObjectId | null = null): Promise<Product[]> {
    console.log("servicega keldi");
    const match: T = { productStatus: ProductStatus.PROSSESS }

    if (inquiry.productCollection) {
      match.productCollection = inquiry.productCollection;
    }
    if (inquiry.search) {
      const literalSearch = inquiry.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      match.productName = { $regex: new RegExp(literalSearch, "i") };
    }
    const sort: T =
      inquiry.order === "productPrice" ?
        { [inquiry.order]: 1 }
        : { [inquiry.order]: -1 };

    const result = await this.productModel
      .aggregate([
        { $match: match },
        { $sort: sort },
        { $skip: (inquiry.page * 1 - 1) * inquiry.limit }, // necha element skip qilinib, undan keyingi elementlar tanlanishini belgilab beradi
        { $limit: inquiry.limit * 1 },
      ]).exec();

    if (result.length === 0) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
    console.log("serviceda validationlardan otdi");
    const liked = memberId ? await this.likeService.likedProducts(memberId, result.map(p => p._id)) : new Set<string>();
    return result.map(p => optionSummary({ ...p, productViews: this.counter(p.productViews), productLikes: this.counter(p.productLikes), isLiked: liked.has(p._id.toString()) }));
  }

  private productId(id: unknown): Types.ObjectId {
    if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw invalidInput();
    return new Types.ObjectId(id);
  }

  public async requireEligibleMember(memberId: Types.ObjectId, session?: ClientSession): Promise<void> {
    const member = await MemberModel.exists({ _id: memberId, memberStatus: MemberStatus.ACTIVE }).session(session ?? null);
    if (!member) throw new Errors(HttpCode.FORBIDDIN, Message.BLOCKED_USER);
  }

  // Schema auto-indexing is disabled; never write until data and indexes have been reviewed.
  private async requireEngagementReady(): Promise<void> {
    if (process.env.B18_ENGAGEMENT_READY !== "true") throw new Error("Engagement migration and index verification required");
    for (const [model, keys] of [
      [ViewModel, ["memberId", "viewGroup", "viewRefId"]],
      [LikeModel, ["memberId", "likeGroup", "likeRefId"]],
    ] as const) {
      const indexes = await model.collection.indexes();
      if (!indexes.some(index => index.unique === true && !index.partialFilterExpression && !index.sparse &&
        Object.keys(index.key).length === keys.length && keys.every((key, i) => Object.keys(index.key)[i] === key && index.key[key] === 1))) {
        throw new Error("Required engagement unique index is missing");
      }
    }
  }

  private async transact<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    await this.requireEngagementReady();
    for (let attempt = 0; attempt < 30; attempt++) {
      const session = await mongoose.startSession();
      try {
        let value: T | undefined;
        await session.withTransaction(async () => { value = await work(session); });
        if (value === undefined) throw new Error("Transaction returned no result");
        return value;
      } catch (error) {
        // A concurrent upsert can lose the unique-index race after its snapshot was taken.
        const conflict = error as { code?: number; keyPattern?: Record<string, number> };
        const keys = conflict.keyPattern && Object.keys(conflict.keyPattern).sort().join(",");
        if (conflict.code !== 11000 || !["likeGroup,likeRefId,memberId", "memberId,viewGroup,viewRefId"].includes(keys ?? "") || attempt === 29) throw error;
      } finally {
        await session.endSession();
      }
    }
    throw new Error("Engagement transaction retry limit reached");
  }

  private counter(value: unknown): number {
    if (value === undefined) return 0; // Only enabled after an audit confirms no missing historical counts.
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Engagement counter requires reconciliation");
    return value;
  }

  public async getProduct(memberId: Types.ObjectId | null, id: string): Promise<Product> {
    const productId = this.productId(id);
    if (!memberId) {
      const product = await this.productModel.findOne({ _id: productId, productStatus: ProductStatus.PROSSESS }).lean().exec();
      if (!product) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      return optionSummary({ ...product, productViews: this.counter(product.productViews), productLikes: this.counter(product.productLikes), isLiked: false });
    }
    return this.transact(async session => {
      await this.requireEligibleMember(memberId, session);
      let product = await this.productModel.findOne({ _id: productId, productStatus: ProductStatus.PROSSESS }).session(session).lean().exec();
      if (!product) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      const created = await this.viewService.insertMemberView({ memberId, viewRefId: productId, viewGroup: ViewGroup.PRODUCT }, session);
      if (created) {
        const count = this.counter(product.productViews);
        if (count >= Number.MAX_SAFE_INTEGER) throw new Error("View counter requires reconciliation");
        product = await this.productModel.findOneAndUpdate(
          { _id: productId, productStatus: ProductStatus.PROSSESS, productViews: product.productViews === undefined ? { $exists: false } : count },
          { $inc: { productViews: 1 } }, { returnDocument: "after", session }).lean().exec();
        if (!product) throw new Error("View counter update failed");
      }
      const liked = await this.likeService.checkLikeExistence({ memberId, likeGroup: LikeGroup.PRODUCT, likeRefId: productId }, session);
      return optionSummary({ ...product, productViews: this.counter(product.productViews), productLikes: this.counter(product.productLikes), isLiked: !!liked });
    });
  }

  public async likeProduct(memberId: Types.ObjectId, id: string): Promise<ProductLikeResult> {
    return this.changeLike(memberId, id, true);
  }

  public async unlikeProduct(memberId: Types.ObjectId, id: string): Promise<ProductLikeResult> {
    return this.changeLike(memberId, id, false);
  }

  private async changeLike(memberId: Types.ObjectId, id: string, like: boolean): Promise<ProductLikeResult> {
    const productId = this.productId(id);
    return this.transact(async session => {
      await this.requireEligibleMember(memberId, session);
      const product = await this.productModel.findOne({ _id: productId, ...(like ? { productStatus: ProductStatus.PROSSESS } : {}) }).session(session).lean().exec();
      if (!product) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      const input = { memberId, likeGroup: LikeGroup.PRODUCT, likeRefId: productId };
      const changed = like ? await this.likeService.insertMemberLike(input, session) : await this.likeService.deleteMemberLike(input, session);
      let count = this.counter(product.productLikes);
      if (changed) {
        if ((!like && count === 0) || (like && count >= Number.MAX_SAFE_INTEGER)) throw new Error("Like counter requires reconciliation");
        const updated = await this.productModel.findOneAndUpdate(
          { _id: productId, ...(like ? { productStatus: ProductStatus.PROSSESS } : {}), productLikes: product.productLikes === undefined ? { $exists: false } : count },
          { $inc: { productLikes: like ? 1 : -1 } }, { returnDocument: "after", session }).lean().exec();
        if (!updated) throw new Error("Like counter update failed");
        count = this.counter(updated.productLikes);
      }
      return { productId: id, productLikes: count, isLiked: like };
    });
  }

  // SSR //
  public async getAllProducts(): Promise<Product[]> {
    return this.productModel.find().exec();
  }

  public async createNewProduct(input: unknown): Promise<Product> {
    const product = normalizeProductInput(input, true);
    if (!isRecord(input) || input.availableSizes === undefined) throw invalidInput();
    const basePrice = money(product.productPrice);
    const options = generateOptions(product.productCollection as ProductCollection, input.availableSizes, input.availableTypes, basePrice, [], input.optionPrices);
    product.productInventoryMode = "SHARED";
    product.productBasePrice = basePrice;
    product.productVariants = options;
    product.productPrice = Math.min(...options.filter(v => v.variantAvailable).map(v => v.variantPrice));
    try { return await this.productModel.create(product); }
    catch (error) { if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) throw invalidInput(); throw new Errors(HttpCode.BAD_REQUEST, Message.CREATE_FAILED); }
  }

  public async updateProduct(id: unknown, input: unknown): Promise<Product> {
    if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw invalidInput();
    const product = normalizeProductInput(input, false);
    if (!isRecord(input)) throw invalidInput();
    const existing = await this.productModel.findById(id).lean().exec();
    if (!existing) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
    const old = existing.productVariants || [];
    const shared = existing.productInventoryMode === "SHARED" || !old.length;
    const category = (product.productCollection || existing.productCollection) as ProductCollection;
    const categoryChanged = category !== existing.productCollection;
    if (categoryChanged && old.length && input.availableSizes === undefined) throw invalidInput();
    if (input.availableTypes !== undefined && input.availableSizes === undefined) throw invalidInput();
    if (input.optionPrices !== undefined && input.availableSizes === undefined) throw invalidInput();
    if (!shared && (product.productPrice !== undefined || product.productCount !== undefined || input.optionPrices !== undefined)) throw invalidInput();
    if (input.availableSizes !== undefined) {
      if (!Object.values(ProductCollection).includes(category)) throw invalidInput();
      if (!shared) {
        // Existing B19 per-option stock cannot be split or reassigned automatically.
        const valid = old.every(v => Object.values(ProductSize).includes(v.variantSize as ProductSize) &&
          (hasTypes(existing.productCollection) ? Object.values(ProductType).includes(v.variantType as ProductType) : !v.variantType));
        if (!valid || categoryChanged) throw invalidInput();
        const requested = generateOptions(category, input.availableSizes, input.availableTypes, existing.productPrice);
        const requestedKeys = new Set(requested.map(v => optionKey(v.variantSize, v.variantType)));
        const oldKeys = new Set(old.map(v => optionKey(v.variantSize, v.variantType)));
        if (oldKeys.size !== old.length || [...requestedKeys].some(key => !oldKeys.has(key))) throw invalidInput();
        const retained = old.map(v => ({ ...v, variantAvailable: requestedKeys.has(optionKey(v.variantSize, v.variantType)) }));
        product.productVariants = retained;
        const enabled = retained.filter(v => v.variantAvailable);
        product.productCount = enabled.reduce((total, v) => total + (v.variantCount || 0), 0);
        product.productPrice = Math.min(...(enabled.length ? enabled : retained).map(v => v.variantPrice));
      } else {
        // Old products without variants can adopt the shared pool without moving inventory.
        const basePrice = money(product.productPrice ?? existing.productBasePrice ?? existing.productPrice);
        const variants = generateOptions(category, input.availableSizes, input.availableTypes, basePrice, old, input.optionPrices);
        product.productInventoryMode = "SHARED";
        product.productBasePrice = basePrice;
        product.productVariants = variants;
        product.productPrice = Math.min(...variants.filter(v => v.variantAvailable).map(v => v.variantPrice));
      }
    } else if (shared && old.length && product.productPrice !== undefined) {
      // A base-price change must recompute generated option prices as well.
      throw invalidInput();
    }
    try {
      const result = await this.productModel.findOneAndUpdate({ _id: new mongoose.Types.ObjectId(id) }, { $set: product }, { new: true, runValidators: true }).exec();
      if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      return result;
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) throw invalidInput();
      throw error;
    }
  }

}

export default ProductService;
