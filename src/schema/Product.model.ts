import mongoose from "mongoose";
import { ProductCollection, ProductSize, ProductStatus, ProductTemperature, ProductVolume } from "../libs/enums/productEnum";

const { Schema } = mongoose;

const productSchema = new Schema(
    {
        productStatus: {
            type: String,
            enum: ProductStatus,
            default: ProductStatus.PAUSE,
        },

        productCollection: {
            type: String,
            enum: ProductCollection,
            required: true,
        },

        productName: {
            type: String,
            required: true,
        },

        productPrice: {
            type: Number,
            required: true,
        },

        productCount: {
            type: Number,
            required: true,
        },

        productSize: {
            type: String,
            enum: ProductSize,
            default: ProductSize.NORMAL,
        },

        productVolume: {
            type: Number,
            enum: ProductVolume,
            default: ProductVolume.ONE
        },

        productTemperature: {
            type: String,
            enum: ProductTemperature,
        },

        productDesc: {
            type: String,
        },

        productImages: {
            type: [String],
            default: [],
        },

        productViews: {
            type: Number,
            default: 0,
        }
    },
    {timestamps: true} // update, create
);

productSchema.index(
    {productName: 1, productSize: 1, productVolume: 1}, 
    {unique: true});
export default mongoose.model("Product", productSchema);
