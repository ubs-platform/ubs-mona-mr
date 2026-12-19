import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, HydratedDocument, Model, Types } from 'mongoose';
import { MongooseSearchUtil } from '@ubs-platform/crud-base';
import type {
    CommentModerationCriteria,
    CommentPageRequest,
    CommentSearchCriteria,
    ISocialCommentModel,
    ISocialCommentRepository,
} from '@ubs-platform/social-repository';
import { SocialComment } from './comment';

@Injectable()
export class MongoSocialCommentRepository implements ISocialCommentRepository {
    constructor(
        @InjectModel(SocialComment.name)
        private readonly model: Model<SocialComment>,
    ) {}

    newModel() {
        return new this.model();
    }

    newId(): string {
        return new Types.ObjectId().toString();
    }

    async findById(id: string) {
        return this.model.findById(id).exec();
    }

    async save(model: ISocialCommentModel) {
        return (model as HydratedDocument<SocialComment>).save();
    }

    async deleteById(id: string) {
        await this.model.findByIdAndDelete(id).exec();
    }

    async deleteByUserId(userId: string) {
        await this.model.deleteMany({ byUserId: userId }).exec();
    }

    async renameAuthor(userId: string, fullName: string) {
        await this.model
            .updateMany({ byUserId: userId }, { byFullName: fullName })
            .exec();
    }

    async incrementChildCount(id: string) {
        await this.model
            .updateOne({ _id: id }, { $inc: { childCommentsCount: 1 } })
            .exec();
    }

    async search(
        criteria: CommentSearchCriteria[],
        sortBy: 'creationDate' | 'votesLength',
        request: CommentPageRequest,
    ) {
        return MongooseSearchUtil.modelSearch<ISocialCommentModel>(
            this.model,
            request.size,
            request.page,
            { [sortBy]: request.direction, _id: request.direction },
            { $match: { $or: criteria.map((c) => this.toFilter(c)) } },
        );
    }

    async searchModeration(
        criteria: CommentModerationCriteria,
        request: CommentPageRequest,
    ) {
        const match: QueryFilter<SocialComment> = {
            ...(criteria.flagsAny?.length
                ? { flags: { $in: criteria.flagsAny } }
                : {}),
            ...(criteria.moderationStatus
                ? {
                      moderationStatus:
                          criteria.moderationStatus as SocialComment['moderationStatus'],
                  }
                : {}),
            ...(criteria.entityGroup
                ? { entityGroup: criteria.entityGroup }
                : {}),
            ...(criteria.flaggedOrShadow
                ? {
                      $or: [
                          { 'flags.0': { $exists: true } },
                          { moderationStatus: 'SHADOW' },
                      ],
                  }
                : {}),
        };
        return MongooseSearchUtil.modelSearch<ISocialCommentModel>(
            this.model,
            request.size,
            request.page,
            { creationDate: request.direction, _id: request.direction },
            { $match: match },
        );
    }

    private toFilter(c: CommentSearchCriteria): QueryFilter<SocialComment> {
        return {
            ...(c.shadowVisibility
                ? {
                      $or: [
                          { moderationStatus: { $ne: 'SHADOW' } },
                          ...(c.shadowVisibility.authorId
                              ? [{ byUserId: c.shadowVisibility.authorId }]
                              : []),
                      ],
                  }
                : {}),
            ...(c.flagsAny?.length ? { flags: { $in: c.flagsAny } } : {}),
            ...(c.moderationStatus == 'SHADOW'
                ? { moderationStatus: 'SHADOW' }
                : {}),
            ...(c.moderationStatus == 'VISIBLE'
                ? { moderationStatus: { $ne: 'SHADOW' } }
                : {}),
            ...(c.mainEntityName ? { mainEntityName: c.mainEntityName } : {}),
            ...(c.mainEntityId ? { mainEntityId: c.mainEntityId } : {}),
            ...(c.entityGroup ? { entityGroup: c.entityGroup } : {}),
            ...(c.textContains
                ? { textContent: { $regex: '.*' + c.textContains + '.*' } }
                : {}),
            ...(c.childEntityId ? { childEntityId: c.childEntityId } : {}),
            ...(c.childEntityName
                ? { childEntityName: c.childEntityName }
                : {}),
            ...(c.childOfCommentId
                ? { childOfCommentId: c.childOfCommentId, isChild: true }
                : { isChild: { $ne: true } }),
        };
    }
}
