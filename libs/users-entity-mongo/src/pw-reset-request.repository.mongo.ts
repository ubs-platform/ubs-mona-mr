import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import type { IPwResetRequestRepository } from '@ubs-platform/users-repository';
import { PwResetRequest } from './pw-reset-request.schema';

@Injectable()
export class MongoPwResetRequestRepository implements IPwResetRequestRepository {
    constructor(
        @InjectModel(PwResetRequest.name)
        private readonly model: Model<PwResetRequest>,
    ) {}

    async create(userId: string, expireAfter: Date) {
        const request = new this.model();
        request.userId = userId;
        request.expireAfter = expireAfter;
        return request.save();
    }

    async findActive(id: string, now: Date) {
        return this.model
            .findOne({ _id: id, expireAfter: { $gt: now } })
            .exec();
    }

    async deleteById(id: string) {
        await this.model.deleteOne({ _id: id }).exec();
    }

    async deleteExpiredOrForUser(now: Date, userId?: string) {
        const conditions: FilterQuery<PwResetRequest>[] = [
            { expireAfter: { $lt: now } },
        ];
        if (userId) {
            conditions.push({ userId });
        }
        await this.model.deleteMany({ $or: conditions }).exec();
    }

    async deleteExpired(now: Date) {
        await this.model.deleteMany({ expireAfter: { $lt: now } }).exec();
    }
}
