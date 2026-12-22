import mongoose, { Model, Types } from "mongoose";
import { createHash, randomUUID } from "crypto";
import Errors, { HttpCode, Message } from "../libs/Errors";
import { OrderStatus } from "../libs/enums/orderEnum";
import { ProductStatus } from "../libs/enums/productEnum";
import { PaymentMethod, PaymentStatus } from "../libs/enums/paymentEnum";
import { MemberStatus, MemberType } from "../libs/enums/memberTypeEnum";
import { invalidInput, isRecord } from "../libs/utils/member";
import { Payment, PaymentConfirmInput, PaymentResult } from "../libs/types/payment";
import { Product, ProductVariant } from "../libs/types/product";
import { Order, OrderItem } from "../libs/types/order";
import { simulatePayment } from "../libs/utils/demoPayment";
import OrderModel from "../schema/Order.model";
import MemberModel from "../schema/Member.model";
import PaymentModel from "../schema/Payment.model";
import CardModel from "../schema/SavedPaymentMethod.model";
import ProductModel from "../schema/Product.model";
import OrderItemModel from "../schema/OrderItem.model";

function id(value: unknown): Types.ObjectId {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) throw invalidInput();
  return new Types.ObjectId(value);
}
const products = ProductModel as unknown as Model<Product>;
const orders = OrderModel as unknown as Model<Order>;
const payments = PaymentModel as unknown as Model<Payment>;

function fields(value: unknown, allowed: string[]): asserts value is Record<string, unknown> {
  if (!isRecord(value) || Object.keys(value).some(key => !allowed.includes(key))) throw invalidInput();
}
export default class PaymentService {
  private async active(memberId: Types.ObjectId, session?: mongoose.ClientSession) {
    if (!await MemberModel.exists({ _id: memberId, memberStatus: MemberStatus.ACTIVE }).session(session ?? null)) throw new Errors(HttpCode.FORBIDDIN, Message.BLOCKED_USER);
  }
  validateInput(input: unknown): asserts input is PaymentConfirmInput {
    fields(input, ["paymentMethod", "outcome", "savedCardId", "idempotencyKey", "confirmedTotal"]);
    if (!Object.values(PaymentMethod).includes(input.paymentMethod as PaymentMethod) || (input.outcome !== undefined && !["SUCCESS", "FAILURE"].includes(input.outcome as string)) || typeof input.idempotencyKey !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(input.idempotencyKey)) throw invalidInput();
    if (input.outcome === "FAILURE" && !(process.env.NODE_ENV === "test" && process.env.DEMO_PAYMENT_FAILURE_TESTS === "true")) throw invalidInput();
    if (input.savedCardId !== undefined && (input.paymentMethod !== PaymentMethod.CARD || typeof input.savedCardId !== "string" || !/^[a-f\d]{24}$/i.test(input.savedCardId))) throw invalidInput();
    if (input.confirmedTotal !== undefined && (typeof input.confirmedTotal !== "number" || !Number.isFinite(input.confirmedTotal) || input.confirmedTotal < 0 || Math.abs(input.confirmedTotal * 100 - Math.round(input.confirmedTotal * 100)) > 1e-7)) throw invalidInput();
  }
  async confirm(member: string, order: string, input: unknown): Promise<PaymentResult> {
    this.validateInput(input);
    const outcome = input.outcome ?? "SUCCESS";
    const memberId = id(member), orderId = id(order);
    const cardId = input.savedCardId === undefined ? undefined : id(input.savedCardId);
    const scopedAttemptId = new Types.ObjectId(createHash("sha256").update(`payment-member:${memberId}:${input.idempotencyKey}`).digest("hex").slice(0, 24));
    // B21.1 used order-scoped IDs; keep them readable for replay and recovery.
    const legacyAttemptId = new Types.ObjectId(createHash("sha256").update(`payment:${orderId}:${input.idempotencyKey}`).digest("hex").slice(0, 24));
    const attemptHash = createHash("sha256").update(JSON.stringify({paymentMethod:input.paymentMethod, outcome, savedCardId: input.savedCardId ?? null, confirmedTotal: input.confirmedTotal ?? null})).digest("hex");
    const session = await mongoose.startSession();
    try {
      let result: PaymentResult | undefined;
      await session.withTransaction(async () => {
        await this.active(memberId, session);
        const current = await orders.findOne({ _id: orderId, memberId }).session(session).lean().exec();
        if (!current) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
        const scopedPrevious = await payments.findById(scopedAttemptId).session(session).lean().exec();
        const legacyPrevious = await payments.findById(legacyAttemptId).session(session).lean().exec();
        if (scopedPrevious && legacyPrevious && String(scopedPrevious._id) !== String(legacyPrevious._id)) throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
        const previous = scopedPrevious ?? legacyPrevious;
        const attemptId = previous?._id ?? scopedAttemptId;
        let recoveringPending = false;
        if (previous) {
          if (String(previous.orderId) !== String(orderId) || String(previous.memberId) !== String(memberId) || previous.attemptHash !== attemptHash) throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
          if (previous.paymentStatus === PaymentStatus.PENDING) {
            if (String(current.paymentId) !== String(attemptId)) throw new Errors(HttpCode.CONFLICT, Message.PAYMENT_PENDING);
            recoveringPending = true;
          } else { result = { payment: previous, order: current }; return; }
        }
        if (current.paymentId && !recoveringPending) {
          const last = await payments.findOne({ _id: current.paymentId, orderId, memberId }).session(session).lean().exec();
          if (!last) throw new Error("Payment reference requires reconciliation");
          if (last.paymentStatus === PaymentStatus.PENDING) throw new Errors(HttpCode.CONFLICT, Message.PAYMENT_PENDING);
          if (last.paymentStatus !== PaymentStatus.FAILED) throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
        }
        if (current.orderStatus !== OrderStatus.PAUSE) throw invalidInput();
        if (cardId && !await CardModel.exists({ _id: cardId, memberId }).session(session)) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
        const items = await OrderItemModel.find({ orderId }).session(session).lean().exec() as unknown as OrderItem[];
        if (!items.length) throw invalidInput();
        const stock = new Map<string, { product: Product; variant?: ProductVariant; count: number }>();
        const prices: Array<{ item: OrderItem; price: number }> = [];
        let cents = 0;
        for (const item of items) {
          if (!Number.isSafeInteger(item.itemQuantity) || item.itemQuantity <= 0) throw invalidInput();
          if (!item.productId) throw invalidInput();
          const product = await products.findOne({ _id: item.productId, productStatus: ProductStatus.PROSSESS }).session(session).lean().exec();
          if (!product) throw invalidInput();
          const variants = product.productVariants || [];
          const variant = item.variantId ? variants.find(v => String(v._id) === String(item.variantId) && v.variantAvailable) : undefined;
          if ((variants.length && !variant) || (!variants.length && item.variantId)) throw invalidInput();
          const shared = product.productInventoryMode === "SHARED" || !variants.length;
          const key = `${product._id}:${shared ? "shared" : variant?._id}`;
          const count = (stock.get(key)?.count || 0) + item.itemQuantity;
          const quantity = shared ? product.productCount : variant?.variantCount;
          if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < count) throw invalidInput();
          stock.set(key, {product, variant: shared ? undefined : variant, count});
          const price = variant ? variant.variantPrice : product.productPrice;
          if (!Number.isFinite(price) || price < 0 || Math.abs(price * 100 - Math.round(price * 100)) > 1e-7) throw invalidInput();
          cents += Math.round(price * 100) * item.itemQuantity;
          if (!Number.isSafeInteger(cents)) throw invalidInput();
          prices.push({ item, price });
        }
        const total = (cents + Math.round(current.orderDelivery * 100)) / 100;
        if (!Number.isFinite(current.orderDelivery) || current.orderDelivery < 0) throw invalidInput();
        if (total !== current.orderTotal && input.confirmedTotal !== total) throw Object.assign(new Errors(HttpCode.CONFLICT, Message.PRICE_CHANGED), { currentTotal: total });
        const claim = await orders.updateOne({ _id: orderId, memberId, orderStatus: OrderStatus.PAUSE, ...(current.paymentId ? { paymentId: current.paymentId } : { paymentId: { $exists: false } }) }, { $set: { paymentId: attemptId, orderTotal: total }, $inc: { paymentVersion: 1 } }, { session });
        if (claim.modifiedCount !== 1) throw new Error("Payment confirmation conflict");
        for (const {item,price} of prices) if (item.itemPrice !== price) await OrderItemModel.updateOne({ _id: item._id, orderId }, { $set: { itemPrice: price } }, { session });
        let pending;
        if (recoveringPending) {
          pending = await payments.findOne({ _id: attemptId, orderId, memberId, paymentStatus: PaymentStatus.PENDING }).session(session).exec();
          if (!pending || pending.paymentAmount !== total) throw new Errors(HttpCode.CONFLICT, Message.PAYMENT_PENDING);
        } else {
          [pending] = await payments.create([{ _id: attemptId, attemptHash, memberId, orderId, paymentMethod: input.paymentMethod, paymentStatus: PaymentStatus.PENDING, paymentAmount: total, paymentCurrency: "USD", paymentReference: `DEMO-${attemptId.toHexString()}`, paymentMode: "DEMO" }], { session });
        }
        const status = simulatePayment(input.paymentMethod, outcome);
        if (status === PaymentStatus.PAID) {
          for (const {product,variant,count} of stock.values()) {
            const updated = variant
              ? await products.updateOne({ _id: product._id, productStatus: ProductStatus.PROSSESS, productCount: { $gte: count }, productVariants: { $elemMatch: { _id: variant._id, variantAvailable: true, variantCount: { $gte: count } } } }, { $inc: { productCount: -count, "productVariants.$.variantCount": -count } }, { session })
              : await products.updateOne({ _id: product._id, productStatus: ProductStatus.PROSSESS, productCount: { $gte: count } }, { $inc: { productCount: -count } }, { session });
            if (updated.modifiedCount !== 1) throw invalidInput();
          }
          await MemberModel.updateOne({ _id: memberId, memberStatus: MemberStatus.ACTIVE, memberType: MemberType.USER }, { $inc: { memberPoints: 1 } }, { session });
          const moved = await orders.updateOne({ _id: orderId, memberId, orderStatus: OrderStatus.PAUSE, paymentId: attemptId }, { $set: { orderStatus: OrderStatus.PROCESS } }, { session });
          if (moved.modifiedCount !== 1) throw invalidInput();
        }
        pending.paymentStatus = status;
        if (status === PaymentStatus.PAID) pending.paidAt = new Date();
        await pending.save({session});
        const updatedOrder = await orders.findById(orderId).session(session).lean().exec();
        if (!updatedOrder) throw new Error("Order disappeared during payment");
        result = { payment: pending, order: updatedOrder };
      });
      if (!result) throw new Error("Payment transaction failed");
      return result;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        const prior = await payments.findById(scopedAttemptId).lean().exec() ?? await payments.findById(legacyAttemptId).lean().exec();
        const current = await orders.findOne({ _id: orderId, memberId }).lean().exec();
        if (prior && current && String(prior.orderId) === String(orderId) && String(prior.memberId) === String(memberId) && prior.attemptHash === attemptHash && prior.paymentStatus !== PaymentStatus.PENDING) return {payment:prior,order:current};
        throw new Errors(HttpCode.CONFLICT, Message.IDEMPOTENCY_CONFLICT);
      }
      throw error;
    } finally { await session.endSession(); }
  }
  async get(member: string, order: string): Promise<PaymentResult> {
    const memberId = id(member), orderId = id(order); await this.active(memberId);
    const current = await orders.findOne({ _id: orderId, memberId }).lean().exec();
    if (!current) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
    const payment = current.paymentId ? await payments.findOne({ _id: current.paymentId, memberId, orderId }).lean().exec() : null;
    if (current.paymentId && !payment) throw new Error("Payment reference requires reconciliation");
    return { payment, order: current };
  }
  async list(member: string) { const memberId = id(member); await this.active(memberId); return CardModel.find({ memberId }).sort({ createdAt: -1 }).lean().exec(); }
  async save(member: string, input: unknown) {
    fields(input, ["cardholderName", "cardBrand", "cardLast4", "expiryMonth", "expiryYear"]);
    const memberId = id(member); await this.active(memberId);
    if (typeof input.cardholderName !== "string" || !/^[\p{L} .'-]{1,80}$/u.test(input.cardholderName.trim()) || !["VISA", "MASTERCARD", "AMEX", "DISCOVER"].includes(input.cardBrand as string) || typeof input.cardLast4 !== "string" || !/^\d{4}$/.test(input.cardLast4) || !Number.isInteger(input.expiryMonth) || Number(input.expiryMonth) < 1 || Number(input.expiryMonth) > 12 || !Number.isInteger(input.expiryYear) || Number(input.expiryYear) < 2000 || Number(input.expiryYear) > 2200) throw invalidInput();
    const card = await CardModel.create({ memberId, cardholderName: input.cardholderName.trim(), cardBrand: input.cardBrand as "VISA" | "MASTERCARD" | "AMEX" | "DISCOVER", cardLast4: input.cardLast4, expiryMonth: Number(input.expiryMonth), expiryYear: Number(input.expiryYear), demoPaymentToken: `demo_${randomUUID()}` });
    const output = card.toObject(); delete (output as { demoPaymentToken?: string }).demoPaymentToken; return output;
  }
  async setDefault(member: string, card: string) {
    const memberId = id(member), cardId = id(card), session = await mongoose.startSession();
    try { await session.withTransaction(async () => {
      await this.active(memberId, session);
      if (!await CardModel.exists({ _id: cardId, memberId }).session(session)) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      await MemberModel.updateOne({ _id: memberId, memberStatus: MemberStatus.ACTIVE }, { $set: { defaultPaymentMethodId: cardId }, $inc: { paymentMethodsVersion: 1 } }, { session });
      await CardModel.updateMany({ memberId, isDefault: true }, { $set: { isDefault: false } }, { session });
      await CardModel.updateOne({ _id: cardId, memberId }, { $set: { isDefault: true } }, { session });
    }); } finally { await session.endSession(); }
    return this.list(member);
  }
  async remove(member: string, card: string) {
    const memberId = id(member), cardId = id(card), session = await mongoose.startSession();
    try { await session.withTransaction(async () => {
      await this.active(memberId, session);
      // Serialize changes to the default pointer with other default/remove operations.
      await MemberModel.updateOne({ _id: memberId, memberStatus: MemberStatus.ACTIVE }, { $unset: { defaultPaymentMethodId: "" }, $inc: { paymentMethodsVersion: 1 } }, { session });
      const removed = await CardModel.findOneAndDelete({ _id: cardId, memberId }, { session }).lean().exec();
      if (!removed) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND);
      if (!removed.isDefault) {
        const current = await CardModel.findOne({ memberId, isDefault: true }).session(session).lean().exec();
        if (current) await MemberModel.updateOne({ _id: memberId }, { $set: { defaultPaymentMethodId: current._id } }, { session });
      }
    }); } finally { await session.endSession(); }
  }
}
