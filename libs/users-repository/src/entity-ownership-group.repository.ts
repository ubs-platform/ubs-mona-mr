import type { RawSearchResult } from '@ubs-platform/crud-base-common';
import {
    IEntityOwnershipGroupInvitationModel,
    IEntityOwnershipGroupModel,
} from './ownership.models';

export const ENTITY_OWNERSHIP_GROUP_REPOSITORY =
    'USERS_ENTITY_OWNERSHIP_GROUP_REPOSITORY';
export const ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY =
    'USERS_ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY';

export interface GroupSearchCriteria {
    /** Case-insensitive substring. */
    nameContains?: string;
    /** Case-insensitive substring. */
    descriptionContains?: string;
    memberUserId?: string;
}

export interface GroupSort {
    field: string;
    direction: 'asc' | 'desc';
}

export interface IEntityOwnershipGroupRepository {
    /** Throws for a malformed id. */
    findById(id: any): Promise<IEntityOwnershipGroupModel | null>;
    /** Null when missing or the id is malformed. */
    findByIdOrNull(id: any): Promise<IEntityOwnershipGroupModel | null>;
    findByCreationKey(key: string): Promise<IEntityOwnershipGroupModel | null>;

    /**
     * Ids of groups where `userId` holds, in the same membership entry, an
     * entity capability for this entity type that satisfies
     * `requestedCapabilities` (alternatives; an empty inner list means any).
     * When `groupId` is given only that group is considered; a malformed
     * `groupId` yields no ids.
     */
    findIdsWithMemberEntityCapability(q: {
        userId: string;
        groupId?: string;
        entityGroup?: string;
        entityName?: string;
        requestedCapabilities?: number[][];
    }): Promise<string[]>;

    /** Groups having any of these users as members. */
    findByAnyMember(userIds: string[]): Promise<IEntityOwnershipGroupModel[]>;
    /**
     * Groups where the user is a member and some member holds one of the
     * group capability sets. NOTE: kept as before: the capability check is not
     * tied to the user's own membership entry, and an empty inner list
     * matches nothing.
     */
    findByMember(
        userId: string,
        requestedCapabilities?: number[][],
    ): Promise<IEntityOwnershipGroupModel[]>;
    search(
        criteria: GroupSearchCriteria,
        sort?: GroupSort,
    ): Promise<IEntityOwnershipGroupModel[]>;
    searchPage(
        criteria: GroupSearchCriteria,
        page: number | string,
        size: number | string,
        sort?: GroupSort,
    ): Promise<RawSearchResult<IEntityOwnershipGroupModel>>;

    /** Groups still holding deprecated string capabilities. */
    findWithLegacyCapabilities(): Promise<IEntityOwnershipGroupModel[]>;

    newModel(fields: Partial<IEntityOwnershipGroupModel>): IEntityOwnershipGroupModel;
    /**
     * Saves a model obtained from this repository. Pass `capabilitiesMutated`
     * when member or entity capability objects were changed in place.
     * @throws UniqueConstraintError when the creation key is already used.
     */
    save(
        model: IEntityOwnershipGroupModel,
        options?: { capabilitiesMutated?: boolean },
    ): Promise<IEntityOwnershipGroupModel>;
    /**
     * Writes the group's members only if nobody changed the group since the
     * model was loaded; returns false on a concurrent change.
     */
    saveMembersIfUnchanged(model: IEntityOwnershipGroupModel): Promise<boolean>;
    deleteById(id: any): Promise<void>;
    /** Creates the unique sparse index on the creation key if missing. */
    ensureIndexes(): Promise<void>;
}

export interface IEntityOwnershipGroupInvitationRepository {
    findById(id: any): Promise<IEntityOwnershipGroupInvitationModel | null>;
    findForGroupAndInvitedUser(
        entityOwnershipGroupId: string,
        invitedUserId: string,
    ): Promise<IEntityOwnershipGroupInvitationModel | null>;
    listForInvitedUser(userId: string): Promise<IEntityOwnershipGroupInvitationModel[]>;
    listForGroup(
        entityOwnershipGroupId: string,
    ): Promise<IEntityOwnershipGroupInvitationModel[]>;
    /** Invitations still holding deprecated string capabilities. */
    findWithLegacyCapabilities(): Promise<IEntityOwnershipGroupInvitationModel[]>;

    newModel(
        fields: Partial<IEntityOwnershipGroupInvitationModel>,
    ): IEntityOwnershipGroupInvitationModel;
    /** Saves a model obtained from this repository. */
    save(
        model: IEntityOwnershipGroupInvitationModel,
    ): Promise<IEntityOwnershipGroupInvitationModel>;
    deleteById(id: any): Promise<void>;
    /** Deletes the invitation only when it was sent to `userId`. */
    deleteForInvitedUser(id: any, userId: string): Promise<void>;
}
