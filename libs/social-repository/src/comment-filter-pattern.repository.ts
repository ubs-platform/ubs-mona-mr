import {
    ICommentFilterPatternFields,
    ICommentFilterPatternModel,
} from './models';

export const SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY =
    'SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY';

export interface ICommentFilterPatternRepository {
    findEnabled(): Promise<ICommentFilterPatternModel[]>;
    /** All patterns in insertion order. */
    findAll(): Promise<ICommentFilterPatternModel[]>;
    create(
        fields: ICommentFilterPatternFields,
    ): Promise<ICommentFilterPatternModel>;
    update(
        id: string,
        fields: ICommentFilterPatternFields,
    ): Promise<ICommentFilterPatternModel | null>;
    deleteById(id: string): Promise<void>;

    /**
     * Replaces every pattern with `items`. If adding fails, the existing set
     * is kept and the error is rethrown. Returns how many old ones were removed.
     */
    replaceAll(items: ICommentFilterPatternFields[]): Promise<number>;
}
