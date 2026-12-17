import mongoose from "mongoose";
import { ProductCollection, ProductSize, ProductStatus, ProductTemperature, ProductVolume, ProductType } from "../libs/enums/productEnum";

const { Schema } = mongoose;

const variantSchema = new Schema({
    variantName: { type: String, required: true, trim: true },
    variantSize: { type: String, enum: ProductSize, required: true },
    variantVolume: { type: Number, min: 0 },
    variantType: { type: String, enum: ProductType },
    variantPrice: { type: Number, required: true, min: 0 },
    variantCount: { type: Number, min: 0, validate: Number.isSafeInteger },
    variantPriceOverride: { type: Number, min: 0 },
    variantAvailable: { type: Boolean, default: true },
});

const productSchema = new Schema(
    {
        productVariants: { type: [variantSchema], default: [] },
        productInventoryMode: { type: String, enum: ["SHARED"] },
        productBasePrice: { type: Number, min: 0 },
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
            enum: [...Object.values(ProductSize), "NORMAL", "SET"],
            default: ProductSize.STANDARD,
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
            type: Number, default: 0, min: 0,
            validate: { validator: Number.isSafeInteger, message: "productViews must be a safe integer" },
        },
        productLikes: {
            type: Number, default: 0, min: 0,
            validate: { validator: Number.isSafeInteger, message: "productLikes must be a safe integer" },
        }
    },
    {timestamps: true} // update, create
);

// Apply category and duplicate rules to newly authored shared options; legacy
// documents remain readable and are not rewritten by this validator.
productSchema.pre("validate", function () {
    if (this.productInventoryMode !== "SHARED") return;
    const typed = this.productCollection === ProductCollection.COFFEE || this.productCollection === ProductCollection.TEA;
    const seen = new Set<string>();
    const variants = this.productVariants as unknown as Array<{ variantSize: string; variantType?: string | null; variantAvailable: boolean }>;
    variants.forEach(option => {
        const key = `${option.variantSize}|${option.variantType || ""}`;
        if (seen.has(key)) this.invalidate("productVariants", "Duplicate product option");
        seen.add(key);
        if (option.variantAvailable && (typed ? !option.variantType : !!option.variantType)) this.invalidate("productVariants", "Type does not match product category");
    });
});

productSchema.index(
    {productName: 1, productSize: 1, productVolume: 1}, 
    {unique: true});
export default mongoose.model("Product", productSchema);
