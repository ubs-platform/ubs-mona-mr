import { IApiKeyModel } from './api-key.models';

export const API_KEY_REPOSITORY = 'USERS_API_KEY_REPOSITORY';

export interface IApiKeyRepository {
    create(fields: Omit<IApiKeyModel, '_id'>): Promise<IApiKeyModel>;
    /** The unrevoked key with this hash that has not expired at `now`. */
    findActiveByHash(keyHash: string, now: Date): Promise<IApiKeyModel | null>;
    /** All keys of the user including revoked ones, newest first. */
    listForUser(userId: string): Promise<IApiKeyModel[]>;
    /**
     * Revokes a key of the user and returns it; null when there is no such
     * key. An already revoked key keeps its original revocation time.
     */
    revoke(id: any, userId: string, now: Date): Promise<IApiKeyModel | null>;
    /** Sets `lastUsedAt` to `now` unless it is already later than `staleBefore`. */
    touch(id: any, now: Date, staleBefore: Date): Promise<void>;
}
