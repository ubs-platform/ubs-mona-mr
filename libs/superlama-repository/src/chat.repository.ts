import type { RawSearchResult } from '@ubs-platform/crud-base-common';
import { IChatMessageModel, IChatSessionModel, LlmAnswerStatus } from './chat.models';

export const CHAT_SESSION_REPOSITORY = 'SUPERLAMA_CHAT_SESSION_REPOSITORY';
export const CHAT_MESSAGE_REPOSITORY = 'SUPERLAMA_CHAT_MESSAGE_REPOSITORY';

export interface IChatSessionRepository {
    newModel(fields: Partial<IChatSessionModel>): IChatSessionModel;
    /** Null when missing or the id is malformed. */
    findById(id: any): Promise<IChatSessionModel | null>;
    /** Saves a model obtained from this repository. */
    save(model: IChatSessionModel): Promise<IChatSessionModel>;
    /** Sessions the user takes part in, newest first. */
    findPageForParticipant(
        userId: string,
        page: number | string,
        size: number | string,
    ): Promise<RawSearchResult<IChatSessionModel>>;
    countByStatus(status: LlmAnswerStatus): Promise<number>;
    findByStatus(status: LlmAnswerStatus): Promise<IChatSessionModel[]>;
}

export interface IChatMessageRepository {
    newModel(fields: Partial<IChatMessageModel>): IChatMessageModel;
    /** Null when missing or the id is malformed. */
    findById(id: any): Promise<IChatMessageModel | null>;
    /** Saves a model obtained from this repository. */
    save(model: IChatMessageModel): Promise<IChatMessageModel>;
    findBySession(sessionId: string): Promise<IChatMessageModel[]>;
    /**
     * The newest `limit` messages of the session created at or before
     * `before`, newest first, optionally excluding one message.
     */
    findRecentBySession(
        sessionId: string,
        before: string | Date,
        excludeMessageId?: string,
        limit?: number,
    ): Promise<IChatMessageModel[]>;
}
