import { Schema } from "mongoose";
import { ViewGroup } from "../libs/enums/viewEnum";
import mongoose from "mongoose";

const viewSchema = new Schema({
  viewGroup: {
    type: String,
    enum: ViewGroup,
    required: true,
  },
  memberId: {
    type: Schema.Types.ObjectId,
    required: true,
    ref: "Member",
  },
  viewRefId: {
    type: Schema.Types.ObjectId,
    required: true,
  },

},
  { timestamps: true, autoIndex: false, autoCreate: false }
);

viewSchema.index({ memberId: 1, viewGroup: 1, viewRefId: 1 }, { unique: true });
viewSchema.index({ viewGroup: 1, viewRefId: 1 });

export default mongoose.model("View", viewSchema);
