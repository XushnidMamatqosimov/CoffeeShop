import { ProductCollection, ProductSize, ProductStatus, ProductTemperature, ProductType } from "../enums/productEnum";
import { Types } from "mongoose";
type ObjectId = Types.ObjectId;

export interface ProductVariant {
    _id: ObjectId;
    variantName: string;
    variantSize?: ProductSize | string | null;
    variantVolume?: number | null;
    variantType?: ProductType | string | null;
    variantPrice: number;
    variantCount?: number | null;
    variantPriceOverride?: number | null;
    variantAvailable: boolean;
}
export type ProductVariantInput = Omit<ProductVariant, "_id"> & { _id?: ObjectId | string };

// Bu bizda DTO class kabi malumot tashib yurish uchun ekan;
export interface ProductInput {
    productVariants?: ProductVariantInput[];
    productStatus?: ProductStatus;
    productCollection: ProductCollection;
    productName: string;
    productPrice: number;
    productCount: number;
    productSize?: ProductSize;
    productVolume?: number;
    productTemperature?: ProductTemperature | null;
    productDesc?: string | null;
    productImages?: string[];
    
}

// entity Databasedan => Userga qaytish u-n
export interface Product {
    _id: ObjectId;
    productVariants: ProductVariant[];
    productInventoryMode?: "SHARED" | null;
    productBasePrice?: number | null;
    availableSizes?: ProductSize[];
    availableTypes?: ProductType[];
    productStatus: ProductStatus;
    productCollection: ProductCollection;
    productName: string;
    productPrice: number;
    productCount: number;
    productSize: ProductSize | string;
    productVolume?: number;
    productTemperature?: ProductTemperature | null;
    productDesc?: string | null;
    productImages: string[];
    productViews: number;
    productLikes: number;
    isLiked?: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProductUpdateInput {
    productVariants?: ProductVariantInput[];
    productStatus?: ProductStatus;
    productCollection?: ProductCollection;
    productName?: string;
    productPrice?: number;
    productCount?: number;
    productSize?: ProductSize;
    productVolume?: number;
    productTemperature?: ProductTemperature | null;
    productDesc?: string | null;
    productImages?: string[];
}

export interface ProductInquiry{
    order: string;
    limit: number;
    page: number;
    productCollection?: ProductCollection;
    search?: string;
}
