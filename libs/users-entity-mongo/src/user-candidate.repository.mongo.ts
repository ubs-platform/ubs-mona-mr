import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    IUserCandidateModel,
    IUserCandidateRepository,
} from '@ubs-platform/users-repository';
import { UserCandiate } from './user-candiate.model';

@Injectable()
export class MongoUserCandidateRepository implements IUserCandidateRepository {
    constructor(
        @InjectModel(UserCandiate.name)
        private readonly model: Model<UserCandiate>,
    ) {}

    newModel() {
        return new this.model();
    }

    async findById(id: any) {
        return this.model.findById(id).exec();
    }

    async findByActivationKey(activationKey: string) {
        return this.model.findOne({ activationKey }).exec();
    }

    async findConflicting(username: string, email: string, excludeId: any) {
        return this.model
            .find({
                $or: [{ username }, { primaryEmail: email }],
                _id: { $ne: excludeId },
            })
            .exec();
    }

    async save(model: IUserCandidateModel) {
        return (model as HydratedDocument<UserCandiate>).save();
    }

    async deleteById(id: any) {
        await this.model.deleteOne({ _id: id }).exec();
    }

    async deleteExpired(now: Date) {
        await this.model.deleteMany({ expireDate: { $lt: now } }).exec();
    }
}
