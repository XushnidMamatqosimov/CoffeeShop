import { ProductCollection, ProductSize, ProductStatus, ProductTemperature } from "../enums/productEnum";
import { Types } from "mongoose";
type ObjectId = Types.ObjectId;

// Bu bizda DTO class kabi malumot tashib yurish uchun ekan;
export interface ProductInput {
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
    productStatus: ProductStatus;
    productCollection: ProductCollection;
    productName: string;
    productPrice: number;
    productCount: number;
    productSize: ProductSize;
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
