import mongoose,  {Schema} from "mongoose";
import { OrderStatus, OrderType } from "../libs/enums/orderEnum";

const orderSchema = new Schema(
    {
        checkoutHash: { type: String },
        paymentVersion: { type: Number, default: 0 },
        paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
        orderType: { type: String, enum: OrderType, required: true },
        orderTotal: {
            type: Number,
            required: true,
        },

        orderDelivery: {
            type: Number,
            required: true,
        },

        orderStatus: {
            type: String,
            enum: OrderStatus,
            default: OrderStatus.PAUSE,
        },

        memberId: {
            type: Schema.Types.ObjectId,
            required: true,
            ref: "Member",
        },
    },
    {timestamps: true}
);

export default mongoose.model("Order", orderSchema);