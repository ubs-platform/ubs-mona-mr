import type { UserKind } from '@ubs-platform/users-common';

/** Fields shared by users and registration candidates. */
interface IUserProfileFields {
    username: string;
    passwordEncyripted: string;
    primaryEmail: string;
    name: string;
    surname: string;
    country: string;
    state: string;
    city: string;
    district: string;
    gender: string;
    pronounce: string;
    roles: string[];
    webSites: string[];
    active: boolean;
    suspended: boolean;
    suspendReason: string;
    activationKey?: string;
    localeCode: string;
}

export interface IUserModel extends IUserProfileFields {
    /** Database id; stringify before exposing it. */
    _id?: any;
    /** Absent on users saved before the field existed: HUMAN. */
    kind?: UserKind;
    activationExpireDate?: Date | null;
    /**
     * Session generation. Tokens carry it as the `tv` claim and are rejected
     * once it no longer matches, so bumping it revokes every issued token.
     */
    tokenVersion: number;
}

export interface IUserCandidateModel extends IUserProfileFields {
    _id?: any;
    expireDate?: Date | null;
}

export interface IEmailChangeRequestModel {
    _id?: any;
    userId: string;
    newEmail: string;
    /** Hash of the confirmation code. */
    code: string;
    expireAfter: Date;
}

export interface IPwResetRequestModel {
    /** Random id, also the secret in the reset link. */
    _id: string;
    userId: string;
    expireAfter: Date;
}
