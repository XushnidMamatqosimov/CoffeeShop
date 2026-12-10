import { ClientSession } from "mongoose";
import { ViewInput } from "../libs/types/view";
import ViewModel from "../schema/Viwe.model";

class ViewService {
  private readonly viewModel = ViewModel;

  public checkViewExistence(input: ViewInput, session?: ClientSession) {
    return this.viewModel.findOne(input).session(session ?? null).exec();
  }

  public async insertMemberView(input: ViewInput, session: ClientSession): Promise<boolean> {
    const result = await this.viewModel.updateOne(input, { $setOnInsert: input }, { upsert: true, session }).exec();
    return result.upsertedCount === 1;
  }
}
export default ViewService;
