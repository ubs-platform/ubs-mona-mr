import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import type {
    IApiKeyModel,
    IApiKeyRepository,
} from '@ubs-platform/users-repository';
import { ApiKey } from './api-key.schema';

@Injectable()
export class MongoApiKeyRepository implements IApiKeyRepository {
    constructor(
        @InjectModel(ApiKey.name) private readonly model: Model<ApiKey>,
    ) {}

    async create(fields: Omit<IApiKeyModel, '_id'>) {
        return this.model.create(fields);
    }

    async findActiveByHash(keyHash: string, now: Date) {
        return this.model
            .findOne({
                keyHash,
                revokedAt: null,
                $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
            })
            .exec();
    }

    async listForUser(userId: string) {
        return this.model.find({ userId }).sort({ createdAt: -1 }).exec();
    }

    async revoke(id: any, userId: string, now: Date) {
        if (!isValidObjectId(id)) return null;
        await this.model
            .updateOne(
                { _id: id, userId, revokedAt: null },
                { $set: { revokedAt: now } },
            )
            .exec();
        return this.model.findOne({ _id: id, userId }).exec();
    }

    async touch(id: any, now: Date, staleBefore: Date) {
        await this.model
            .updateOne(
                {
                    _id: id,
                    $or: [
                        { lastUsedAt: null },
                        { lastUsedAt: { $lte: staleBefore } },
                    ],
                },
                { $set: { lastUsedAt: now } },
            )
            .exec();
    }
}
