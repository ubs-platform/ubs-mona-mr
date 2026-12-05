import type { IRepositoryWrap } from '@ubs-platform/crud-base';
import type { IUserMessageSearch } from '@ubs-platform/feedback-common';
import { IUserMessageModel } from './user-message.model';

/** Nest injection token for {@link IUserMessageRepository}. */
export const USER_MESSAGE_REPOSITORY = 'FEEDBACK_USER_MESSAGE_REPOSITORY';

/**
 * User message persistence. Services depend on this interface only;
 * database-specific queries live in the implementing entity library.
 */
export interface IUserMessageRepository extends IRepositoryWrap<
    IUserMessageModel,
    string,
    unknown
> {
    /** Creates an unsaved model instance for this repository. */
    newModel(): IUserMessageModel;

    /**
     * Translates a search DTO into this repository's native filter, for
     * `find`/`modelSearch`. The result is opaque to callers.
     */
    searchQuery(s?: Partial<IUserMessageSearch>): Promise<unknown>;

    /** Sets the reply, marks the message RESOLVED and returns it; null if missing. */
    resolve(id: string, reply: string): Promise<IUserMessageModel | null>;
}
