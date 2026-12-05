import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    IEmailChangeRequestModel,
    IEmailChangeRequestRepository,
} from '@ubs-platform/users-repository';
import { EmailChangeRequest } from './email-change-request.schema';

@Injectable()
export class MongoEmailChangeRequestRepository
    implements IEmailChangeRequestRepository
{
    constructor(
        @InjectModel(EmailChangeRequest.name)
        private readonly model: Model<EmailChangeRequest>,
    ) {}

    newModel() {
        return new this.model();
    }

    async save(model: IEmailChangeRequestModel) {
        return (model as HydratedDocument<EmailChangeRequest>).save();
    }

    async findForUser(id: any, userId: string) {
        return this.model.findOne({ _id: id, userId }).exec();
    }

    async deleteExpired(now: Date) {
        await this.model.deleteMany({ expireAfter: { $lt: now } }).exec();
    }
}
