import { ISocialCommentMetaModel } from './models';

export const SOCIAL_COMMENT_META_REPOSITORY = 'SOCIAL_COMMENT_META_REPOSITORY';

export interface CommentMetaKey {
    entityGroup?: string;
    mainEntityName?: string;
    mainEntityId?: string;
}

export interface ISocialCommentMetaRepository {
    findByKey(key: CommentMetaKey): Promise<ISocialCommentMetaModel | null>;
    /** Creates and saves a meta that allows commenting. */
    createDefault(key: CommentMetaKey): Promise<ISocialCommentMetaModel>;
    /** Saves a model obtained from this repository, including nested lengths. */
    save(model: ISocialCommentMetaModel): Promise<ISocialCommentMetaModel>;
}
