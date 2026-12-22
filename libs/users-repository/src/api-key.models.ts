export interface IApiKeyModel {
    _id?: any;
    /** The service account the key acts as. */
    userId: string;
    name: string;
    /** First characters of the key, for recognising it in lists. */
    keyPrefix: string;
    /** SHA-256 of the key; the key itself is never stored. */
    keyHash: string;
    scopes: string[];
    createdByUserId: string;
    createdAt: Date;
    expiresAt?: Date;
    lastUsedAt?: Date;
    /** Revoked keys are kept as an audit record. */
    revokedAt?: Date;
}
