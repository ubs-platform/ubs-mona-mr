import { IOAuthLoginSessionModel, IUserOAuthLinkModel } from './oauth.models';

export const USER_OAUTH_LINK_REPOSITORY = 'USERS_USER_OAUTH_LINK_REPOSITORY';
export const OAUTH_LOGIN_SESSION_REPOSITORY =
    'USERS_OAUTH_LOGIN_SESSION_REPOSITORY';

export interface IUserOAuthLinkRepository {
    findByProviderSubject(
        provider: string,
        subject: string,
    ): Promise<IUserOAuthLinkModel | null>;
    findForUser(id: any, userId: string): Promise<IUserOAuthLinkModel | null>;
    /** The user's links, oldest first. */
    listForUser(userId: string): Promise<IUserOAuthLinkModel[]>;
    countForUserExcept(userId: string, excludeId: any): Promise<number>;
    create(fields: Omit<IUserOAuthLinkModel, '_id'>): Promise<IUserOAuthLinkModel>;
    /** Saves a model obtained from this repository. */
    save(model: IUserOAuthLinkModel): Promise<IUserOAuthLinkModel>;
    deleteById(id: any): Promise<void>;
}

export interface IOAuthLoginSessionRepository {
    /** Creates a session with a new random key. */
    create(
        fields: Omit<IOAuthLoginSessionModel, '_id' | 'linkAttempts'>,
    ): Promise<IOAuthLoginSessionModel>;
    /** Session that expires after `now`. */
    findActive(key: string, now: Date): Promise<IOAuthLoginSessionModel | null>;
    /**
     * Atomically counts a link attempt on an unexpired session that has an
     * `existingUserId`, and returns it after the increment; null otherwise.
     * Must be atomic so parallel requests cannot exceed the attempt limit.
     */
    incrementLinkAttempt(
        key: string,
        now: Date,
    ): Promise<IOAuthLoginSessionModel | null>;
    deleteById(key: string): Promise<void>;
}
