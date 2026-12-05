import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    IApplicationSocialRestrictionModel,
    IApplicationSocialRestrictionRepository,
    SocialRestrictionType,
} from '@ubs-platform/social-repository';
import { ApplicationSocialRestriction } from './application-social-restriction';

@Injectable()
export class MongoApplicationSocialRestrictionRepository implements IApplicationSocialRestrictionRepository {
    constructor(
        @InjectModel(ApplicationSocialRestriction.name)
        private readonly model: Model<ApplicationSocialRestriction>,
    ) {}

    async findActive(
        userId: string,
        restriction: SocialRestrictionType,
        now: Date,
    ) {
        return this.model
            .findOne({
                userId,
                restriction,
                $or: [{ endless: true }, { until: { $gte: now } }],
            })
            .exec();
    }

    async create(fields: Omit<IApplicationSocialRestrictionModel, '_id'>) {
        const restriction = new this.model(fields);
        await restriction.save();
        return restriction;
    }

    async save(model: IApplicationSocialRestrictionModel) {
        return (model as HydratedDocument<ApplicationSocialRestriction>).save();
    }

    async deleteExpired(now: Date) {
        const res = await this.model
            .deleteMany({ endless: { $eq: false }, until: { $lt: now } })
            .exec();
        return res.deletedCount ?? 0;
    }

    async deleteByUser(userId: string, restriction: SocialRestrictionType) {
        await this.model
            .deleteMany({
                userId: { $eq: userId },
                restriction: { $eq: restriction },
            })
            .exec();
    }
}
