import { Types } from "mongoose";
import { Order } from "./order";
import { PaymentMethod, PaymentStatus } from "../enums/paymentEnum";

export interface Payment {
  _id: Types.ObjectId;
  memberId: Types.ObjectId;
  orderId: Types.ObjectId;
  attemptHash?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentAmount: number;
  paymentCurrency: string;
  paymentReference: string;
  paymentMode: "DEMO";
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentConfirmInput {
  idempotencyKey: string;
  paymentMethod: PaymentMethod;
  outcome?: "SUCCESS" | "FAILURE";
  savedCardId?: string;
  confirmedTotal?: number;
}

export interface PaymentResult { order: Order; payment: Payment | null }
