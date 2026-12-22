import { Types } from "mongoose";
type ObjectId = Types.ObjectId;
import { OrderStatus, OrderType } from "../enums/orderEnum";
import { Product } from "./product";

export interface OrderItem {
    _id: ObjectId;
    itemQuantity: number;
    itemPrice: number;
    variantId?: ObjectId;
    variantName?: string;
    variantSize?: string;
    variantVolume?: number;
    variantType?: string;
    productName?: string;
    productId: ObjectId;
    orderId?: ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

export interface Order {
    _id: ObjectId;
    orderType?: OrderType; // Historical orders may not have this field.
    paymentId?: ObjectId | null;
    checkoutHash?: string | null;
    paymentVersion?: number;
    orderTotal: number;
    orderDelivery: number;
    orderStatus: OrderStatus;
    memberId: ObjectId;
    createdAt: Date;
    updatedAt: Date;
    /** from aggrigarions **/ 
    orderItems?: OrderItem[];
    productData?: Product[];
}

export interface OrderCreateInput { idempotencyKey: string; orderType: OrderType; items: OrderItemInput[]; }

export interface OrderItemInput {
    itemQuantity: number;
    itemPrice?: number;
    variantId?: ObjectId;
    productId: ObjectId;
    orderId?: ObjectId;
}

export interface OrderInquiry {
    page: number;
    limit: number;
    orderStatus: OrderStatus;
}

export interface OrderUpdateInput {
    orderId: string;
    orderStatus: OrderStatus;
}
