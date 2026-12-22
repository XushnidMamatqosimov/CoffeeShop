import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  memberId: { type: Schema.Types.ObjectId, ref: "Member", required: true },
  cardholderName: { type: String, required: true },
  cardBrand: { type: String, enum: ["VISA", "MASTERCARD", "AMEX", "DISCOVER"], required: true },
  cardLast4: { type: String, match: /^\d{4}$/, required: true },
  expiryMonth: { type: Number, min: 1, max: 12, required: true },
  expiryYear: { type: Number, required: true },
  demoPaymentToken: { type: String, required: true, select: false },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true });
export default mongoose.model("SavedPaymentMethod", schema);
