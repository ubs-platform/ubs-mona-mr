import { IEntityOwnershipModel } from './ownership.models';

export const ENTITY_OWNERSHIP_REPOSITORY = 'USERS_ENTITY_OWNERSHIP_REPOSITORY';

export interface OwnershipIdentity {
    entityGroup?: string;
    entityName?: string;
    entityId?: string;
}

/**
 * Ownership search. Every given field must match.
 *
 * `requestedCapabilities` is a list of alternatives: a user has access when
 * it holds every capability of at least one inner list. An empty inner list
 * means "any capability".
 */
export interface OwnershipQuery {
    entityGroup?: string;
    entityName?: string;
    entityId?: string;
    /** Only ownerships with an entity id (ignored when `entityId` is given). */
    requireEntityId?: boolean;
    entityOwnershipGroupId?: string;
    /**
     * The user must hold the capabilities directly, or the ownership must
     * belong to one of `viaGroupIds`.
     */
    access?: {
        userId: string;
        requestedCapabilities?: number[][];
        viaGroupIds: string[];
    };
}

export interface IEntityOwnershipRepository {
    findMany(query: OwnershipQuery): Promise<IEntityOwnershipModel[]>;
    findEntityIds(query: OwnershipQuery): Promise<string[]>;
    /** Entity ids, newest ownership first. */
    findEntityIdsPage(
        query: OwnershipQuery,
        page: number,
        size: number,
    ): Promise<{ ids: string[]; total: number }>;
    findOneByIdentity(
        identity: OwnershipIdentity,
    ): Promise<IEntityOwnershipModel | null>;
    existsForGroup(entityOwnershipGroupId: string): Promise<boolean>;

    /** Ownerships still holding a deprecated string capability. */
    findWithLegacyCapabilities(): Promise<IEntityOwnershipModel[]>;

    /** Unsaved ownership with these fields. */
    newModel(fields: Partial<IEntityOwnershipModel>): IEntityOwnershipModel;
    /** Saves a model obtained from this repository, including nested capabilities. */
    save(model: IEntityOwnershipModel): Promise<IEntityOwnershipModel>;

    /**
     * Atomically inserts the ownership when no ownership with this identity
     * exists. A concurrent insert of the same identity is not an error.
     */
    insertIfMissing(
        identity: Required<OwnershipIdentity>,
        fields: Partial<IEntityOwnershipModel>,
    ): Promise<void>;

    /**
     * Sets the user's direct capabilities, adding the user when absent.
     * Returns false when the ownership does not exist.
     */
    setUserCapabilities(
        identity: OwnershipIdentity,
        userId: string,
        capabilities: number[],
    ): Promise<boolean>;
    removeUser(identity: OwnershipIdentity, userId: string): Promise<void>;
    /** Removes the user's direct capabilities from every ownership of the group. */
    removeUserFromGroupOwnerships(
        entityOwnershipGroupId: string,
        userId: string,
    ): Promise<void>;
    deleteByIdentity(identity: OwnershipIdentity): Promise<void>;
}
