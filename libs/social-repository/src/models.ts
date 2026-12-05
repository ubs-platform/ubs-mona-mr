export type CommentModerationStatus = 'VISIBLE' | 'SHADOW';

export interface ISocialCommentModel {
    _id: string;
    entityGroup: string;
    mainEntityName: string;
    mainEntityId: string;
    childEntityName: string;
    childEntityId: string;
    textContent: string;
    isChild: boolean;
    childOfCommentId: string;
    byUserId: string;
    byFullName: string;
    creationDate: Date;
    lastEditDate: Date;
    editCount: number;
    childCommentsCount: number;
    upvoteUserIds: string[];
    downvoteUserIds: string[];
    votesLength: number;
    ipAddress: string;
    /** Moderation flags; shown to moderators only. */
    flags: string[];
    moderationStatus: CommentModerationStatus;
    /** When set, the comment is deleted at this time. */
    shadowExpiresAt?: Date;
    /** Already counted in totals before it was shadowed. */
    shadowCounted?: boolean;
}

export interface ICommentTotalCacheMapItem {
    childEntityName: string;
    childEntityId: string;
    length: number;
}

export interface ISocialCommentMetaModel {
    _id: string;
    entityGroup: string;
    mainEntityName: string;
    mainEntityId: string;
    commentingStatus: 'ALLOW' | 'ARCHIVE' | 'DISABLE';
    commentingDisabledUserIds: string[];
    subItemLengths: ICommentTotalCacheMapItem[];
}

export type CommentFilterAction =
    | 'FLAG_ONLY'
    | 'PENALTY_POINT'
    | 'SHADOW'
    | 'DROP'
    | 'REJECT_ERROR'
    | 'BAN_USER';

/** Writable fields of a comment filter pattern. */
export interface ICommentFilterPatternFields {
    pattern: string;
    type: 'REGEX' | 'STRING';
    flag?: string;
    action: CommentFilterAction;
    banDurationHours?: number;
    /** Empty means global. */
    entityGroup?: string;
    obfuscationResistant: boolean;
    enabled: boolean;
    note?: string;
}

/** A stored pattern as a plain object. */
export interface ICommentFilterPatternModel extends ICommentFilterPatternFields {
    _id: string;
}

export type SocialRestrictionType = 'COMMENT' | 'POST';

export interface IApplicationSocialRestrictionModel {
    _id: string;
    userId: string;
    restriction: SocialRestrictionType;
    until: Date;
    endless: boolean;
    note: string;
}
