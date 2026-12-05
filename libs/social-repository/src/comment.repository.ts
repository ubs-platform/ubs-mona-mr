import type { RawSearchResult } from '@ubs-platform/crud-base-common';
import { CommentModerationStatus, ISocialCommentModel } from './models';

export const SOCIAL_COMMENT_REPOSITORY = 'SOCIAL_COMMENT_REPOSITORY';

/** One alternative of a comment search; a search matches any of them. */
export interface CommentSearchCriteria {
    entityGroup?: string;
    mainEntityName?: string;
    mainEntityId?: string;
    childEntityName?: string;
    childEntityId?: string;
    /** Substring of the text. */
    textContains?: string;
    /** Replies of this comment; when empty, only top-level comments match. */
    childOfCommentId?: string;
    /** Has at least one of these flags. */
    flagsAny?: string[];
    /** SHADOW: only shadow comments; VISIBLE: anything but shadow. */
    moderationStatus?: CommentModerationStatus;
    /**
     * When set, shadow comments are hidden except those by `authorId`.
     * Leave unset to include shadow comments (moderators).
     */
    shadowVisibility?: { authorId?: string };
}

/** Moderator listing filters; all given filters must match. */
export interface CommentModerationCriteria {
    flagsAny?: string[];
    /** Exact moderation status. */
    moderationStatus?: string;
    entityGroup?: string;
    /** Has any flag or is shadowed. */
    flaggedOrShadow?: boolean;
}

export interface CommentPageRequest {
    page: number | string;
    size: number | string;
    direction: 1 | -1;
}

export interface ISocialCommentRepository {
    newModel(): ISocialCommentModel;
    /** A fresh id in this repository's format, never stored. */
    newId(): string;
    findById(id: string): Promise<ISocialCommentModel | null>;
    /** Saves a model obtained from this repository. */
    save(model: ISocialCommentModel): Promise<ISocialCommentModel>;
    deleteById(id: string): Promise<void>;
    deleteByUserId(userId: string): Promise<void>;
    renameAuthor(userId: string, fullName: string): Promise<void>;
    incrementChildCount(id: string): Promise<void>;

    /** Matches any criterion; sorted by the field, then id, in `direction`. */
    search(
        criteria: CommentSearchCriteria[],
        sortBy: 'creationDate' | 'votesLength',
        request: CommentPageRequest,
    ): Promise<RawSearchResult<ISocialCommentModel>>;

    /** Sorted by creation date, then id, in `direction`. */
    searchModeration(
        criteria: CommentModerationCriteria,
        request: CommentPageRequest,
    ): Promise<RawSearchResult<ISocialCommentModel>>;
}
