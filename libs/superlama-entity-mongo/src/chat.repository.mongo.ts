import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, isValidObjectId, Model } from 'mongoose';
import { MongooseSearchUtil } from '@ubs-platform/crud-base';
import type {
    IChatMessageModel,
    IChatMessageRepository,
    IChatSessionModel,
    IChatSessionRepository,
    LlmAnswerStatus,
} from '@ubs-platform/superlama-repository';
import { ChatMessage } from './chat-message-model';
import { ChatSession } from './chat-session.model';

@Injectable()
export class MongoChatSessionRepository implements IChatSessionRepository {
    constructor(@InjectModel(ChatSession.name) private readonly model: Model<ChatSession>) {}

    newModel(fields: Partial<IChatSessionModel>) {
        return new this.model(fields);
    }

    async findById(id: any) {
        if (!isValidObjectId(id)) return null;
        return this.model.findById(id).exec();
    }

    async save(model: IChatSessionModel) {
        return (model as HydratedDocument<ChatSession>).save();
    }

    async findPageForParticipant(userId: string, page: number | string, size: number | string) {
        return MongooseSearchUtil.modelSearch<ChatSession>(
            this.model,
            size,
            page,
            { creationDate: -1 },
            { $match: { userParticipantsIds: { $in: [userId] } } },
        );
    }

    async countByStatus(status: LlmAnswerStatus) {
        return this.model.countDocuments({ llmAnswerStatus: status }).exec();
    }

    async findByStatus(status: LlmAnswerStatus) {
        return this.model.find({ llmAnswerStatus: status }).exec();
    }
}

@Injectable()
export class MongoChatMessageRepository implements IChatMessageRepository {
    constructor(@InjectModel(ChatMessage.name) private readonly model: Model<ChatMessage>) {}

    newModel(fields: Partial<IChatMessageModel>) {
        return new this.model(fields);
    }

    async findById(id: any) {
        if (!isValidObjectId(id)) return null;
        return this.model.findById(id).exec();
    }

    async save(model: IChatMessageModel) {
        return (model as HydratedDocument<ChatMessage>).save();
    }

    async findBySession(sessionId: string) {
        return this.model.find({ sessionId }).exec();
    }

    async findRecentBySession(
        sessionId: string,
        before: string | Date,
        excludeMessageId?: string,
        limit = 10,
    ) {
        return this.model
            .find({
                sessionId,
                createdAt: { $lte: before instanceof Date ? before.toISOString() : before },
                ...(excludeMessageId && isValidObjectId(excludeMessageId)
                    ? { _id: { $ne: excludeMessageId } }
                    : {}),
            })
            .sort({ createdAt: 'desc' })
            .limit(limit)
            .exec();
    }
}
