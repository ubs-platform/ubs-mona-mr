import { IPwResetRequestModel } from './user.models';

export const PW_RESET_REQUEST_REPOSITORY = 'USERS_PW_RESET_REQUEST_REPOSITORY';

export interface IPwResetRequestRepository {
    /** Creates and saves a request with a new random id. */
    create(userId: string, expireAfter: Date): Promise<IPwResetRequestModel>;
    /** Request with this id that expires after `now`. */
    findActive(id: string, now: Date): Promise<IPwResetRequestModel | null>;
    deleteById(id: string): Promise<void>;
    /** Removes expired requests and, when given, every request of `userId`. */
    deleteExpiredOrForUser(now: Date, userId?: string): Promise<void>;
    deleteExpired(now: Date): Promise<void>;
}
