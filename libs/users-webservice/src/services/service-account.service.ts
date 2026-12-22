import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { CacheManagerService } from '@ubs-platform/cache-manager';
import {
    API_KEY_PREFIX,
    API_KEY_SCOPE_PATTERN,
    ApiKeyCreateDTO,
    ApiKeyCreatedDTO,
    ApiKeyDTO,
    ServiceAccountCreateDTO,
    ServiceAccountDTO,
    UserAuthBackendDTO,
} from '@ubs-platform/users-common';
import {
    API_KEY_REPOSITORY,
    USER_REPOSITORY,
} from '@ubs-platform/users-repository';
import type {
    IApiKeyModel,
    IApiKeyRepository,
    IUserModel,
    IUserRepository,
} from '@ubs-platform/users-repository';
import { UserService } from './user.service';

const KEY_PREFIX_LENGTH = API_KEY_PREFIX.length + 6;
const LAST_USED_RESOLUTION_MS = 60 * 1000;
/** Upper bound on how long another users instance may accept a revoked key. */
const VERIFY_CACHE_MS = 1000;

const verifyCacheKey = (keyHash: string) => `apikey-verify ${keyHash}`;

/** Non-human users and the API keys that act as them. See docs/architecture/api-keys.md. */
@Injectable()
export class ServiceAccountService {
    private readonly logger = new Logger(ServiceAccountService.name);

    constructor(
        @Inject(USER_REPOSITORY) private users: IUserRepository,
        @Inject(API_KEY_REPOSITORY) private apiKeys: IApiKeyRepository,
        private userService: UserService,
        private cacheman: CacheManagerService,
    ) {}

    async list(): Promise<ServiceAccountDTO[]> {
        return (await this.users.findServiceAccounts()).map(toAccountDto);
    }

    async create(data: ServiceAccountCreateDTO): Promise<ServiceAccountDTO> {
        const name = requireName(data?.name);
        const user = this.users.newModel();
        user.kind = 'SERVICE';
        user.username = `svc-${slugify(name)}-${randomBytes(4).toString('hex')}`;
        // `.invalid` is reserved (RFC 2606), so nobody can own this address.
        // A value is kept because e-mail lookups would match a missing one.
        user.primaryEmail = `${user.username}@service.invalid`;
        user.name = name;
        user.surname = '';
        user.roles = [];
        user.active = true;
        return toAccountDto(await this.users.save(user));
    }

    async setSuspended(
        id: string,
        suspended: boolean,
    ): Promise<ServiceAccountDTO> {
        if (typeof suspended !== 'boolean') {
            throw new BadRequestException('suspended-required');
        }
        const user = await this.requireAccount(id);
        user.suspended = suspended;
        const saved = await this.users.save(user);
        this.userService.invalidateAuthCache(saved._id);
        return toAccountDto(saved);
    }

    async listKeys(accountId: string): Promise<ApiKeyDTO[]> {
        const user = await this.requireAccount(accountId);
        return (await this.apiKeys.listForUser(String(user._id))).map(toKeyDto);
    }

    async createKey(
        accountId: string,
        data: ApiKeyCreateDTO,
        createdBy: UserAuthBackendDTO,
    ): Promise<ApiKeyCreatedDTO> {
        const name = requireName(data?.name);
        const scopes = requireScopes(data.scopes);
        const expiresAt = parseExpiry(data.expiresAt);
        const user = await this.requireAccount(accountId);

        const key = API_KEY_PREFIX + randomBytes(32).toString('base64url');
        const saved = await this.apiKeys.create({
            userId: String(user._id),
            name,
            keyPrefix: key.slice(0, KEY_PREFIX_LENGTH),
            // The key is random and long, so a fast hash is enough here.
            keyHash: createHash('sha256').update(key).digest('hex'),
            scopes,
            createdByUserId: createdBy.id,
            createdAt: new Date(),
            expiresAt,
        });
        return { ...toKeyDto(saved), key };
    }

    async revokeKey(accountId: string, keyId: string): Promise<ApiKeyDTO> {
        const user = await this.requireAccount(accountId);
        const revoked = await this.apiKeys.revoke(
            keyId,
            String(user._id),
            new Date(),
        );
        if (!revoked) {
            throw new NotFoundException('api-key-not-found');
        }
        this.cacheman.invalidateStr(verifyCacheKey(revoked.keyHash));
        return toKeyDto(revoked);
    }

    /** The user a key acts as, or null when the key must be rejected. */
    async verifyKeyHash(keyHash: string): Promise<UserAuthBackendDTO | null> {
        if (typeof keyHash !== 'string') {
            return null;
        }
        // CONSTANT, unlike the other auth caches: a busy key must not keep
        // its own entry alive past expiry or revocation.
        return this.cacheman.getOrCallAsync(
            verifyCacheKey(keyHash),
            () => this.resolveKeyHash(keyHash),
            { livetime: VERIFY_CACHE_MS, livetimeExtending: 'CONSTANT' },
        );
    }

    private async resolveKeyHash(
        keyHash: string,
    ): Promise<UserAuthBackendDTO | null> {
        const now = new Date();
        const key = await this.apiKeys.findActiveByHash(keyHash, now);
        if (!key) {
            return null;
        }
        // Null when the account is suspended, inactive or deleted.
        const user = await this.userService.findUserAuthBackend(key.userId);
        if (user?.kind !== 'SERVICE') {
            return null;
        }
        this.apiKeys
            .touch(
                key._id,
                now,
                new Date(now.getTime() - LAST_USED_RESOLUTION_MS),
            )
            .catch((e) => this.logger.warn(`lastUsedAt not saved: ${e}`));
        return {
            ...user,
            // ADMIN passes every role check, which would defeat the scopes.
            roles: (user.roles ?? []).filter((role) => role !== 'ADMIN'),
            apiKey: { id: String(key._id), scopes: [...key.scopes] },
        };
    }

    private async requireAccount(id: string): Promise<IUserModel> {
        const user = await this.users.findServiceAccount(id);
        if (!user) {
            throw new NotFoundException('service-account-not-found');
        }
        return user;
    }
}

function requireName(name: unknown): string {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed || trimmed.length > 100) {
        throw new BadRequestException('invalid-name');
    }
    return trimmed;
}

function requireScopes(scopes: unknown): string[] {
    if (
        !Array.isArray(scopes) ||
        !scopes.length ||
        !scopes.every(
            (s) => typeof s === 'string' && API_KEY_SCOPE_PATTERN.test(s),
        )
    ) {
        throw new BadRequestException('invalid-scopes');
    }
    return [...new Set<string>(scopes)];
}

function parseExpiry(value: Date | string | undefined): Date | undefined {
    if (value == null) {
        return undefined;
    }
    const date = new Date(value);
    if (!(date.getTime() > Date.now())) {
        throw new BadRequestException('invalid-expires-at');
    }
    return date;
}

function slugify(name: string): string {
    const slug = name
        .replace(/[ıİ]/g, 'i')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 30)
        .replace(/^-+|-+$/g, '');
    return slug || 'account';
}

function toAccountDto(user: IUserModel): ServiceAccountDTO {
    return {
        id: String(user._id),
        name: user.name,
        username: user.username,
        suspended: !!user.suspended,
    };
}

function toKeyDto(key: IApiKeyModel): ApiKeyDTO {
    return {
        id: String(key._id),
        name: key.name,
        keyPrefix: key.keyPrefix,
        scopes: [...key.scopes],
        createdAt: key.createdAt,
        expiresAt: key.expiresAt,
        lastUsedAt: key.lastUsedAt,
        revokedAt: key.revokedAt,
    };
}
