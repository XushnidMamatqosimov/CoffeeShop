import { shapeIntMogooseObjectId } from "../libs/config";
import Errors, { HttpCode } from "../libs/Errors";
import { Member } from "../libs/types/member";
import { Order, OrderInquiry, OrderCreateInput, OrderUpdateInput } from "../libs/types/order";
import OrderModel from "../schema/Order.model";
import OrderItemModel from "../schema/OrderItem.model";
import { Message } from "../libs/Errors";
import mongoose, { Types } from "mongoose";
import { createHash } from "crypto";
import ProductModel from "../schema/Product.model";
import PaymentModel from "../schema/Payment.model";
import { ProductStatus } from "../libs/enums/productEnum";
import { invalidInput } from "../libs/utils/member";
import { OrderStatus, OrderType } from "../libs/enums/orderEnum";
import { PaymentMethod, PaymentStatus } from "../libs/enums/paymentEnum";

class OrderService {
  private readonly orderModel;
  private readonly orderItemModel;

  constructor() {
    this.orderModel = OrderModel;
    this.orderItemModel = OrderItemModel;
  }

  public async createOrder(member: Member, input: OrderCreateInput, checkoutContext?: unknown): Promise<Order> {
    if (!input || typeof input.idempotencyKey !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.idempotencyKey) || !Object.values(OrderType).includes(input.orderType) || !Array.isArray(input.items) || !input.items.length) throw invalidInput();
    const allowedFields = checkoutContext === undefined ? ["idempotencyKey", "orderType", "items"] : ["idempotencyKey", "orderType", "items", "payment"];
    if (Object.keys(input).some(key => !allowedFields.includes(key))) throw invalidInput();
    const memberId = shapeIntMogooseObjectId(member._id);
    const orderId = new Types.ObjectId(createHash("sha256").update(`checkout:${memberId}:${input.idempotencyKey}`).digest("hex").slice(0, 24));
    const checkoutHash = createHash("sha256").update(JSON.stringify({ orderType: input.orderType, items: input.items, payment: checkoutContext ?? null }, (_key, value) => {
      if (value && typeof value === "object" && !Array.isArray(value)) return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
      return value;
    })).digest("hex");
    const existing = await this.orderModel.findById(orderId).lean().exec();
    if (existing) {
      if (String(existing.memberId) !== String(memberId) || existing.checkoutHash !== checkoutHash) throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
      return existing;
    }
    const items: Array<Record<string, unknown>> = [];
    const quantities = new Map<string, number>();
    let cents = 0;
    for (const item of input.items) {
      if (!item || !Types.ObjectId.isValid(String(item.productId)) || !Number.isSafeInteger(item.itemQuantity) || item.itemQuantity <= 0) throw invalidInput();
      const product = await ProductModel.findOne({ _id: item.productId, productStatus: ProductStatus.PROSSESS }).lean().exec();
      if (!product) throw invalidInput();
      const variants = product.productVariants || [];
      const available = variants.filter(v => v.variantAvailable);
      const variant = item.variantId ? available.find(v => String(v._id) === String(item.variantId)) : available.length === 1 ? available[0] : undefined;
      if ((variants.length && !variant) || (!variants.length && item.variantId)) throw invalidInput();
      const shared = product.productInventoryMode === "SHARED" || !variants.length;
      const key = `${product._id}:${shared ? "shared" : variant?._id}`;
      const count = (quantities.get(key) || 0) + item.itemQuantity;
      quantities.set(key, count);
      const stock = shared ? product.productCount : variant?.variantCount;
      if (typeof stock !== "number" || !Number.isSafeInteger(stock) || count > stock) throw invalidInput();
      const price = variant ? variant.variantPrice : product.productPrice;
      if (!Number.isFinite(price) || price < 0 || Math.abs(price * 100 - Math.round(price * 100)) > 1e-7) throw invalidInput();
      cents += Math.round(price * 100) * item.itemQuantity;
      if (!Number.isSafeInteger(cents)) throw invalidInput();
      items.push({ productId: product._id, productName: product.productName, itemQuantity: item.itemQuantity, itemPrice: price,
        ...(variant ? { variantId: variant._id, variantName: variant.variantName, variantSize: variant.variantSize, variantVolume: variant.variantVolume, variantType: variant.variantType } : {}) });
    }
    const delivery = 0;
    const session = await mongoose.startSession();
    try {
      let order: Order | undefined;
      await session.withTransaction(async () => {
        const [created] = await this.orderModel.create([{ _id: orderId, checkoutHash, orderTotal: (cents + delivery * 100) / 100, orderDelivery: delivery, orderType: input.orderType, memberId }], { session });
        await this.orderItemModel.insertMany(items.map(item => ({ ...item, orderId: created._id })), { session });
        order = created;
      });
      if (!order) throw new Error("Order transaction failed");
      return order;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        const prior = await this.orderModel.findById(orderId).lean().exec();
        if (prior && String(prior.memberId) === String(memberId) && prior.checkoutHash === checkoutHash) return prior;
        throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
      }
      throw error;
    } finally { await session.endSession(); }
  }

  public async getAdminOrders(page: number, limit: number, status?: OrderStatus, type?: OrderType, method?: PaymentMethod, paymentStatus?: PaymentStatus): Promise<Order[]> {
    return this.orderModel.aggregate([
      { $match: { ...(status ? { orderStatus: status } : {}), ...(type ? { orderType: type } : {}) } },
      { $lookup: { from: "payments", localField: "paymentId", foreignField: "_id", as: "payments" } },
      { $match: { ...(method ? { "payments.paymentMethod": method } : {}), ...(paymentStatus ? { "payments.paymentStatus": paymentStatus } : {}) } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: (page - 1) * limit }, { $limit: limit },
      { $lookup: { from: "oderItems", localField: "_id", foreignField: "orderId", as: "orderItems" } },
      { $lookup: { from: "products", localField: "orderItems.productId", foreignField: "_id", as: "productData" } },
      { $lookup: { from: "members", let: { id: "$memberId" }, pipeline: [{ $match: { $expr: { $eq: ["$_id", "$$id"] } } }, { $project: { memberNick: 1 } }], as: "customer" } },
    ]).exec();
  }

  public async updateAdminOrder(input: OrderUpdateInput): Promise<Order> {
    return this.transition(input);
  }

  private async transition(input: OrderUpdateInput, memberId?: Types.ObjectId): Promise<Order> {
    if (!input || !Types.ObjectId.isValid(String(input.orderId))) throw invalidInput();
    const preceding: Partial<Record<OrderStatus, OrderStatus>> = { [OrderStatus.PROCESS]: OrderStatus.PAUSE, [OrderStatus.FINISH]: OrderStatus.PROCESS, [OrderStatus.DELETE]: OrderStatus.PAUSE };
    if (input.orderStatus === OrderStatus.PROCESS) throw new Errors(HttpCode.BAD_REQUEST, Message.UPDATE_FAILED);
    const previous = preceding[input.orderStatus];
    if (!previous) throw invalidInput();
    const session = await mongoose.startSession();
    try {
      let result: Order | null = null;
      await session.withTransaction(async () => {
        result = await this.orderModel.findOneAndUpdate({ _id: input.orderId, orderStatus: previous, ...(memberId ? { memberId } : {}) }, { $set: { orderStatus: input.orderStatus } }, { new: true, session }).exec();
        if (!result) throw new Errors(HttpCode.BAD_REQUEST, Message.UPDATE_FAILED);
        if (input.orderStatus === OrderStatus.DELETE && result.paymentId) {
          const paid = await PaymentModel.exists({ _id: result.paymentId, orderId: (result as Order)._id, paymentStatus: { $in: [PaymentStatus.PAID, PaymentStatus.PENDING] } }).session(session);
          if (paid) throw new Errors(HttpCode.BAD_REQUEST, Message.UPDATE_FAILED);
        }
        if (input.orderStatus === OrderStatus.FINISH) {
          const payment = await PaymentModel.exists({ _id: result.paymentId, orderId: (result as Order)._id, paymentStatus: PaymentStatus.PAID }).session(session);
          if (!payment) throw new Errors(HttpCode.BAD_REQUEST, Message.UPDATE_FAILED);
        }
      });
      if (!result) throw new Errors(HttpCode.BAD_REQUEST, Message.UPDATE_FAILED);
      return result;
    } finally { await session.endSession(); }
  }

  public async getMyOrders(member: Member, inquiry: OrderInquiry): Promise<Order[]> {
    const memberId = shapeIntMogooseObjectId(member._id);
    const maches = { memberId: memberId, orderStatus: inquiry.orderStatus }

    const result = await this.orderModel.aggregate([
      { $match: maches },
      { $sort: { updatedAt: -1 } },
      { $skip: (inquiry.page - 1) * inquiry.limit },
      { $limit: inquiry.limit },
      {
        $lookup: {
          from: "oderItems",
          localField: "_id",
          foreignField: "orderId",
          as: "orderItems",
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "orderItems.productId",
          foreignField: "_id",
          as: "productData",
        },
      },
      { $lookup: { from: "payments", localField: "paymentId", foreignField: "_id", as: "payments" } },
    ]).exec();
    if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
    return result;
  }

  public async updateOrder(member: Member, input: OrderUpdateInput): Promise<Order> {
    return this.transition(input, shapeIntMogooseObjectId(member._id));
  }
}

export default OrderService;
