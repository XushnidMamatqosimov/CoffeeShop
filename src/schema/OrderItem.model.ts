import mongoose, { Schema } from "mongoose";

const orderItemSchema = new Schema(
    {
        variantId: { type: Schema.Types.ObjectId },
        variantName: String,
        variantSize: String,
        variantVolume: Number,
        variantType: String,
        productName: String,
        itemQuantity: {
            type: Number,
            required: true,
        },

        itemPrice: {
            type: Number,
            required: true,
        },

        orderId: {
            type: Schema.Types.ObjectId,
            ref: "Order",
        },

        productId: {
            type: Schema.Types.ObjectId,
            ref: "Product"
        },
    }, 
    {timestamps: true, collection: "oderItems"}
);

export default mongoose.model("OrderItem", orderItemSchema);