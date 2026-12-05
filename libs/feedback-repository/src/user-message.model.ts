import { IFileMetaDto } from '@ubs-platform/feedback-common';

export type UserMessageStatus = 'WAITING' | 'RESOLVED';

/**
 * Persisted shape of a user message, independent of the database.
 * Each feedback-entity-* library maps its own entity to this shape.
 */
export interface IUserMessageModel {
    _id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNumber?: string;
    summary?: string;
    message?: string;
    fileUrls?: IFileMetaDto[];
    type?: string;
    creationDate?: Date;
    status?: UserMessageStatus;
    reply?: string;
    relatedUrl?: string;
    localeCode?: string;
    ipAddress?: string;
}
