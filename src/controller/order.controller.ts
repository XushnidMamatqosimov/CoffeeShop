import { Response } from "express";
import Errors, { HttpCode } from "../libs/Errors";
import { T } from "../libs/types/common";
import { UserRequest } from "../libs/types/member";
import OrderService from "../model/Order.service";
import PaymentService from "../model/Payment.service";
import { isRecord, invalidInput } from "../libs/utils/member";
import { OrderInquiry, OrderUpdateInput } from "../libs/types/order";
import { PaymentMethod, PaymentStatus } from "../libs/enums/paymentEnum";
import { OrderStatus, OrderType } from "../libs/enums/orderEnum";

const orderService = new OrderService();
const paymentService: PaymentService = new PaymentService();

const orderController: T = {};
orderController.createOrder = async (req: UserRequest, res: Response) => {
  try {
    console.log("CreateOrder controller");
    if (!req.member) throw Errors.standard;
    const order = await orderService.createOrder(req.member, req.body);

    res.status(HttpCode.CREATED).json({order});
  } catch (err) {
    console.log("GetProducts: ", err);
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
} 

orderController.checkout = async (req: UserRequest, res: Response) => {
  let createdOrderId: string | undefined;
  try {
    if (!req.member) throw Errors.standard;
    if (!isRecord(req.body) || !isRecord(req.body.payment) || Object.keys(req.body.payment).includes("idempotencyKey")) throw invalidInput();
    const payment = { ...req.body.payment, idempotencyKey: req.body.idempotencyKey };
    paymentService.validateInput(payment);
    const order = await orderService.createOrder(req.member, req.body as unknown as import("../libs/types/order").OrderCreateInput, req.body.payment);
    createdOrderId = String(order._id);
    res.json(await paymentService.confirm(String(req.member._id), String(order._id), payment));
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(createdOrderId ? Object.assign(err, { orderId: createdOrderId }) : err);
    else res.status(Errors.standard.code).json({ ...Errors.standard, ...(createdOrderId ? { orderId: createdOrderId } : {}) });
  }
};

orderController.getMyOrders = async (req: UserRequest, res: Response) => {
  try {
    console.log("getMyOrders controller");
    if (!req.member) throw Errors.standard;
    const {page, limit, orderStatus } = req.query;
    const inquiry: OrderInquiry = {
      page: Number(page),
      limit: Number(limit),
      orderStatus: orderStatus as OrderStatus
    }
    console.log("inquiry: ", inquiry);

   const ordersList = await orderService.getMyOrders(req.member, inquiry);

    res.status(HttpCode.OK).json({ordersList});
  } catch (err) {
    console.log("GetMyOrders: ", err);
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
} 

orderController.updateOrder = async (req: UserRequest, res: Response) => {
  try {
    console.log("UpdateOrder controller");
    if (!req.member) throw Errors.standard;
    const input: OrderUpdateInput = req.body;
    const updatedOrder = await orderService.updateOrder(req.member, input);
    console.log("updateedOrder: ", updatedOrder);

    res.status(HttpCode.OK).json({updatedOrder});
  } catch (err) {
    console.log("updateOrder: ", err);
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(Errors.standard.code).json(Errors.standard);
  }
} 

orderController.getAdminOrders = async (req: UserRequest, res: Response) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const status = Object.values(OrderStatus).includes(req.query.status as OrderStatus) ? req.query.status as OrderStatus : undefined;
    const type = Object.values(OrderType).includes(req.query.type as OrderType) ? req.query.type as OrderType : undefined;
    const method = Object.values(PaymentMethod).includes(req.query.method as PaymentMethod) ? req.query.method as PaymentMethod : undefined;
    const paymentStatus = Object.values(PaymentStatus).includes(req.query.paymentStatus as PaymentStatus) ? req.query.paymentStatus as PaymentStatus : undefined;
    const orders = await orderService.getAdminOrders(page, 8, status, type, method, paymentStatus);
    res.render("orders", { orders, page, status: status || "", type: type || "", method: method || "", paymentStatus: paymentStatus || "" });
  } catch (err) { res.status(500).send("Unable to load orders."); }
};
orderController.updateAdminOrder = async (req: UserRequest, res: Response) => {
  try {
    const order = await orderService.updateAdminOrder({ orderId: String(req.params.id), orderStatus: req.body.orderStatus });
    res.json({ order });
  } catch (err) {
    if (err instanceof Errors) res.status(err.code).json(err);
    else res.status(500).json(Errors.standard);
  }
};



export default orderController;
