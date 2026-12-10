import { ClientSession, Types } from "mongoose";
import { LikeInput } from "../libs/types/like";
import { LikeGroup } from "../libs/enums/likeEnum";
import LikeModel from "../schema/Like.model";

class LikeService {
  private readonly likeModel = LikeModel;

  public checkLikeExistence(input: LikeInput, session?: ClientSession) {
    return this.likeModel.findOne(input).session(session ?? null).exec();
  }

  public async insertMemberLike(input: LikeInput, session: ClientSession): Promise<boolean> {
    const result = await this.likeModel.updateOne(input, { $setOnInsert: input }, { upsert: true, session }).exec();
    return result.upsertedCount === 1;
  }

  public async deleteMemberLike(input: LikeInput, session: ClientSession): Promise<boolean> {
    const result = await this.likeModel.deleteOne(input, { session }).exec();
    return result.deletedCount === 1;
  }

  public async likedProducts(memberId: Types.ObjectId, ids: Types.ObjectId[]): Promise<Set<string>> {
    const records = await this.likeModel.find({ memberId, likeGroup: LikeGroup.PRODUCT, likeRefId: { $in: ids } })
      .select({ likeRefId: 1, _id: 0 }).lean().exec();
    return new Set(records.map(record => record.likeRefId.toString()));
  }
}
export default LikeService;
