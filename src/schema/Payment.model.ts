import mongoose, { Schema } from "mongoose";
import { PaymentMethod, PaymentStatus } from "../libs/enums/paymentEnum";
const schema = new Schema({
  attemptHash: { type: String },
  memberId: { type: Schema.Types.ObjectId, ref: "Member", required: true },
  orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
  paymentMethod: { type: String, enum: PaymentMethod, required: true },
  paymentStatus: { type: String, enum: PaymentStatus, required: true },
  paymentAmount: { type: Number, min: 0, required: true },
  paymentCurrency: { type: String, required: true },
  paymentReference: { type: String, required: true },
  paymentMode: { type: String, enum: ["DEMO"], required: true },
  paidAt: Date,
}, { timestamps: true });
export default mongoose.model("Payment", schema);
