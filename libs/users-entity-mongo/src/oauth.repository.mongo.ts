import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    IOAuthLoginSessionModel,
    IOAuthLoginSessionRepository,
    IUserOAuthLinkModel,
    IUserOAuthLinkRepository,
} from '@ubs-platform/users-repository';
import { UserOAuthLink } from './user-oauth-link.schema';
import { OAuthLoginSession } from './oauth-login-session.schema';

@Injectable()
export class MongoUserOAuthLinkRepository implements IUserOAuthLinkRepository {
    constructor(
        @InjectModel(UserOAuthLink.name)
        private readonly model: Model<UserOAuthLink>,
    ) {}

    async findByProviderSubject(provider: string, subject: string) {
        return this.model.findOne({ provider, subject }).exec();
    }

    async findForUser(id: any, userId: string) {
        return this.model.findOne({ _id: id, userId }).exec();
    }

    async listForUser(userId: string) {
        return this.model.find({ userId }).sort({ linkedAt: 1 }).exec();
    }

    async countForUserExcept(userId: string, excludeId: any) {
        return this.model
            .countDocuments({ userId, _id: { $ne: excludeId } })
            .exec();
    }

    async create(fields: Omit<IUserOAuthLinkModel, '_id'>) {
        return this.model.create(fields);
    }

    async save(model: IUserOAuthLinkModel) {
        return (model as HydratedDocument<UserOAuthLink>).save();
    }

    async deleteById(id: any) {
        await this.model.deleteOne({ _id: id }).exec();
    }
}

@Injectable()
export class MongoOAuthLoginSessionRepository
    implements IOAuthLoginSessionRepository
{
    constructor(
        @InjectModel(OAuthLoginSession.name)
        private readonly model: Model<OAuthLoginSession>,
    ) {}

    async create(
        fields: Omit<IOAuthLoginSessionModel, '_id' | 'linkAttempts'>,
    ) {
        return this.model.create(fields);
    }

    async findActive(key: string, now: Date) {
        return this.model
            .findOne({ _id: key, expireAfter: { $gt: now } })
            .exec();
    }

    async incrementLinkAttempt(key: string, now: Date) {
        return this.model
            .findOneAndUpdate(
                {
                    _id: key,
                    existingUserId: { $exists: true },
                    expireAfter: { $gt: now },
                },
                { $inc: { linkAttempts: 1 } },
                { returnDocument: 'after' },
            )
            .exec();
    }

    async deleteById(key: string) {
        await this.model.deleteOne({ _id: key }).exec();
    }
}
