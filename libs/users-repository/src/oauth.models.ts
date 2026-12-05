/** Connects a local user to an account at an external identity provider. */
export interface IUserOAuthLinkModel {
    _id?: any;
    userId: string;
    /** Provider name, for example `google`. */
    provider: string;
    /** The provider's stable account identifier (the OIDC `sub` claim). */
    subject: string;
    /** E-mail reported by the provider when linked; informational only. */
    email?: string;
    linkedAt: Date;
    lastLoginAt?: Date;
}

/**
 * Short-lived record of a verified provider identity awaiting registration
 * or a password confirmation. Clients only receive the `_id`.
 */
export interface IOAuthLoginSessionModel {
    /** Random id, also the client's session key. */
    _id: string;
    provider: string;
    subject: string;
    email: string;
    name?: string;
    surname?: string;
    picture?: string;
    /** Set when a local user already owns `email`; linking then needs a password. */
    existingUserId?: string;
    linkAttempts: number;
    /** The session is removed once this has passed. */
    expireAfter: Date;
}
