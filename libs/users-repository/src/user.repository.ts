import type { RawSearchResult } from '@ubs-platform/crud-base-common';
import { IUserModel } from './user.models';

export const USER_REPOSITORY = 'USERS_USER_REPOSITORY';

export interface IUserRepository {
    newModel(): IUserModel;
    findAll(): Promise<IUserModel[]>;
    findPage(
        page: number | string,
        size: number | string,
    ): Promise<RawSearchResult<IUserModel>>;
    findById(id: any): Promise<IUserModel | null>;
    count(): Promise<number>;

    findServiceAccounts(): Promise<IUserModel[]>;
    /** The SERVICE user with this id; null for a human or a malformed id. */
    findServiceAccount(id: any): Promise<IUserModel | null>;

    /** Users whose username or e-mail matches. */
    findByUsernameOrEmail(
        username: string,
        email: string,
    ): Promise<IUserModel[]>;

    /** The human user whose username or e-mail equals `login`; for signing in. */
    findOneByLogin(login: string): Promise<IUserModel | null>;

    findByEmailExcludingId(email: string, excludeId: any): Promise<IUserModel[]>;

    findOneByEmail(email: string): Promise<IUserModel | null>;
    existsByUsername(username: string): Promise<boolean>;

    /** Whether the user has `role` or ADMIN; false for a malformed id. */
    hasRoleOrAdmin(userId: string, role: string): Promise<boolean>;

    /** Current session generation; undefined when the user does not exist. */
    findTokenVersion(id: any): Promise<number | undefined>;

    /** Bumps the session generation; null when the user does not exist. */
    incrementTokenVersion(id: any): Promise<number | null>;

    /** Saves a model obtained from this repository. */
    save(model: IUserModel): Promise<IUserModel>;
    deleteById(id: any): Promise<void>;
}
