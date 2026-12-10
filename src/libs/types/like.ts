import { Types } from "mongoose";
import { LikeGroup } from "../enums/likeEnum";

export interface Like {
  _id: Types.ObjectId;
  likeGroup: LikeGroup;
  memberId: Types.ObjectId;
  likeRefId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface LikeInput {
  memberId: Types.ObjectId;
  likeGroup: LikeGroup;
  likeRefId: Types.ObjectId;
}

export interface ProductLikeResult {
  productId: string;
  productLikes: number;
  isLiked: boolean;
}
