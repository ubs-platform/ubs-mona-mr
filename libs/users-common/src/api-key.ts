/**
 * Marks a bearer token as an API key, so it can be told apart from a session
 * JWT (and recognised by secret scanners) without a lookup.
 */
export const API_KEY_PREFIX = 'ubs_';

/** `resource:action`, for example `postral.invoice:finalize`. */
export const API_KEY_SCOPE_PATTERN =
    /^[a-z0-9][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)*:[a-z][a-z-]*$/;

/** Set on the current user when the request was made with an API key. */
export class ApiKeyPrincipalDTO {
    id: string;
    scopes: string[];
}

export class ServiceAccountDTO {
    id: string;
    name: string;
    /** Also the login to use when inviting the account to an ownership group. */
    username: string;
    suspended: boolean;
}

export class ServiceAccountCreateDTO {
    name: string;
}

export class ApiKeyDTO {
    id: string;
    name: string;
    /** First characters of the key, to recognise it; not usable as a key. */
    keyPrefix: string;
    scopes: string[];
    createdAt: Date;
    expiresAt?: Date;
    lastUsedAt?: Date;
    revokedAt?: Date;
}

export class ApiKeyCreateDTO {
    name: string;
    scopes: string[];
    /** Absent means the key works until it is revoked. */
    expiresAt?: Date | string;
}

export class ApiKeyCreatedDTO extends ApiKeyDTO {
    /** The key itself. Returned only here; just its hash is stored. */
    key: string;
}
