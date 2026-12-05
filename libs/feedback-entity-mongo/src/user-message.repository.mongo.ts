import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { MongoRepositoryWrap } from '@ubs-platform/crud-base';
import { IUserMessageSearch } from '@ubs-platform/feedback-common';
import type { IUserMessageRepository } from '@ubs-platform/feedback-repository';
import { UserMessage } from './user-message.model';

@Injectable()
export class MongoUserMessageRepository
    extends MongoRepositoryWrap<UserMessage>
    implements IUserMessageRepository
{
    constructor(@InjectModel(UserMessage.name) model: Model<UserMessage>) {
        super(model);
    }

    newModel(): UserMessage {
        return new this.m();
    }

    async resolve(id: string, reply: string): Promise<UserMessage | null> {
        const exist = await this.m.findById(id).exec();
        if (!exist) {
            return null;
        }
        exist.reply = reply;
        exist.status = 'RESOLVED';
        await exist.save();
        return exist;
    }

    async searchQuery(
        s?: Partial<IUserMessageSearch>,
    ): Promise<FilterQuery<UserMessage>> {
        const c = {} as FilterQuery<UserMessage>;
        if (!s) {
            return c;
        }
        if (s._id) {
            c._id = s._id;
        }
        if (s.firstName) {
            c.firstName = this.regexSearch(s.firstName);
        }
        if (s.lastName) {
            c.lastName = this.regexSearch(s.lastName);
        }
        if (s.message) {
            c.message = this.regexSearch(s.message);
        }
        if (s.phoneNumber) {
            c.phoneNumber = this.regexSearch(s.phoneNumber);
        }
        if (s.summary) {
            c.summary = this.regexSearch(s.summary);
        }
        if (s.type) {
            c.type = s.type;
        }
        if (s.status) {
            c.status = s.status;
        }
        if (s.creationDateGte || s.creationDateLte) {
            const range: { $gte?: Date; $lte?: Date } = {};
            if (s.creationDateGte) {
                range.$gte = new Date(s.creationDateGte);
            }
            if (s.creationDateLte) {
                range.$lte = new Date(s.creationDateLte);
            }
            c.creationDate = range;
        }
        return c;
    }

    private regexSearch(str: string): { $regex: string } {
        return { $regex: '.*' + str + '.*' };
    }
}
