import mongoose, { Schema } from "mongoose";
import { LikeGroup } from "../libs/enums/likeEnum";

const likeSchema = new Schema({
  likeGroup: { type: String, enum: LikeGroup, required: true },
  memberId: { type: Schema.Types.ObjectId, required: true, ref: "Member" },
  likeRefId: { type: Schema.Types.ObjectId, required: true },
}, { timestamps: true, autoIndex: false, autoCreate: false });

likeSchema.index({ memberId: 1, likeGroup: 1, likeRefId: 1 }, { unique: true });
likeSchema.index({ likeGroup: 1, likeRefId: 1 });

export default mongoose.model("Like", likeSchema);
