import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    CommentMetaKey,
    ISocialCommentMetaModel,
    ISocialCommentMetaRepository,
} from '@ubs-platform/social-repository';
import { SocialCommentMeta } from './comment-meta';

@Injectable()
export class MongoSocialCommentMetaRepository implements ISocialCommentMetaRepository {
    constructor(
        @InjectModel(SocialCommentMeta.name)
        private readonly model: Model<SocialCommentMeta>,
    ) {}

    async findByKey(key: CommentMetaKey) {
        return this.model
            .findOne({
                entityGroup: key.entityGroup,
                mainEntityId: key.mainEntityId,
                mainEntityName: key.mainEntityName,
            })
            .exec();
    }

    async createDefault(key: CommentMetaKey) {
        const meta = new this.model({
            entityGroup: key.entityGroup,
            mainEntityId: key.mainEntityId,
            mainEntityName: key.mainEntityName,
            commentingStatus: 'ALLOW',
            bannedUsers: [],
            length: 0,
        });
        await meta.save();
        return meta;
    }

    async save(model: ISocialCommentMetaModel) {
        const doc = model as HydratedDocument<SocialCommentMeta>;
        // Lengths are edited in place inside the array; mongoose cannot see that.
        doc.markModified('subItemLengths');
        return doc.save();
    }
}
