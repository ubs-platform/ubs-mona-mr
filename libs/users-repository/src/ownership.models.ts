import type { Capability } from '@ubs-platform/users-common';

export interface IUserCapability {
    userId?: string;
    capabilities: Capability[];
    /** @deprecated string-based capability; migrated to `capabilities`. */
    capability?: string;
}

export interface IEntityOwnershipModel {
    _id?: any;
    /** Users and their capabilities for this entity. */
    userCapabilities: IUserCapability[];
    /** Ownership group whose members also get access. */
    entityOwnershipGroupId?: string;
    /** Usually the application name. */
    entityGroup?: string;
    /** Entity type, for example Project or Document. */
    entityName?: string;
    /** Id of the entity in the external system. */
    entityId?: string;
    /** Roles that can override the ownership settings. */
    overriderRoles?: string[];
}

export interface IGroupEntityCapability {
    entityGroup: string;
    entityName: string;
    capabilities: Capability[];
    /** @deprecated string-based capability; migrated to `capabilities`. */
    capability?: string;
}

export interface IGroupUserCapability {
    userId?: string;
    /** @deprecated string-based capability; migrated to `groupCapabilities`. */
    groupCapability?: string;
    groupCapabilities: Capability[];
    userFullName?: string;
    entityCapabilities: IGroupEntityCapability[];
}

export interface IEntityOwnershipGroupModel {
    _id?: any;
    /** Idempotency key of the create request (hashed with the user id). */
    creationKey?: string;
    creationFingerprint?: string;
    userCapabilities: IGroupUserCapability[];
    name?: string;
    description?: string;
    overriderRoles?: string[];
}

export interface IEntityOwnershipGroupInvitationModel {
    _id?: any;
    invitedUserName: string;
    invitedUserId: string;
    invitedByUserId: string;
    invitedByUserName: string;
    entityOwnershipGroupId: string;
    /** @deprecated string-based capability; migrated to `groupCapabilities`. */
    groupCapability?: string;
    groupCapabilities: number[];
    entityCapabilities: IGroupEntityCapability[];
    createdAt: Date;
    eogName: string;
    eogDescription: string;
    eogId: string;
}
