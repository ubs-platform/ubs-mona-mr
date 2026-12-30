import { CacheManagerService } from '@ubs-platform/cache-manager';
import type {
    IApiKeyRepository,
    IEmailChangeRequestRepository,
    IOAuthLoginSessionRepository,
    IPwResetRequestRepository,
    IUserCandidateRepository,
    IUserOAuthLinkRepository,
    IUserRepository,
} from '@ubs-platform/users-repository';
import * as Mongo from '@ubs-platform/users-entity-mongo';
import * as Sql from '@ubs-platform/users-entity-sql';
import { createConnection } from 'mongoose';
import { DataSource } from 'typeorm';
import { ServiceAccountService } from './service-account.service';
import { UserCommonService } from './user-common.service';
import { UserRegisterService } from './user-register.service';
import { UserService } from './user.service';

interface TestDatabase {
    users: IUserRepository;
    candidates: IUserCandidateRepository;
    emailChanges: IEmailChangeRequestRepository;
    resets: IPwResetRequestRepository;
    links: IUserOAuthLinkRepository;
    sessions: IOAuthLoginSessionRepository;
    apiKeys: IApiKeyRepository;
    clear: () => Promise<unknown>;
    close: () => Promise<unknown>;
}

// ownership.persistence.spec.ts may run at the same time with its own tables.
const ENTITIES = Sql.USERS_SQL_ENTITIES.filter(
    (entity) => !entity.name.startsWith('EntityOwnership'),
);

async function openSql(url: string): Promise<TestDatabase> {
    const source = await new DataSource({
        type: 'mariadb', // the protocol of the URL wins
        url,
        entities: ENTITIES,
        synchronize: true,
        timezone: 'Z',
    }).initialize();
    // The tables must not be altered again at every start.
    const pending = await source.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((q) => q.query)).toEqual([]);
    const of = (entity: any): any => source.getRepository(entity);
    return {
        users: new Sql.SqlUserRepository(of(Sql.UserEntity)),
        candidates: new Sql.SqlUserCandidateRepository(
            of(Sql.UserCandidateEntity),
        ),
        emailChanges: new Sql.SqlEmailChangeRequestRepository(
            of(Sql.EmailChangeRequestEntity),
        ),
        resets: new Sql.SqlPwResetRequestRepository(
            of(Sql.PwResetRequestEntity),
        ),
        links: new Sql.SqlUserOAuthLinkRepository(of(Sql.UserOAuthLinkEntity)),
        sessions: new Sql.SqlOAuthLoginSessionRepository(
            of(Sql.OAuthLoginSessionEntity),
        ),
        apiKeys: new Sql.SqlApiKeyRepository(of(Sql.ApiKeyEntity)),
        clear: () => Promise.all(ENTITIES.map((e) => of(e).clear())),
        close: () => source.destroy(),
    };
}

async function openMongo(url: string): Promise<TestDatabase> {
    const connection = await createConnection(url).asPromise();
    const models: any[] = [];
    const of = (entity: { name: string }, schema: any): any => {
        models.push(connection.model(entity.name, schema));
        return models[models.length - 1];
    };
    const db = {
        users: new Mongo.MongoUserRepository(of(Mongo.User, Mongo.UserSchema)),
        candidates: new Mongo.MongoUserCandidateRepository(
            of(Mongo.UserCandiate, Mongo.UserCandiateSchema),
        ),
        emailChanges: new Mongo.MongoEmailChangeRequestRepository(
            of(Mongo.EmailChangeRequest, Mongo.EmailChangeRequestSchema),
        ),
        resets: new Mongo.MongoPwResetRequestRepository(
            of(Mongo.PwResetRequest, Mongo.PwResetRequestSchema),
        ),
        links: new Mongo.MongoUserOAuthLinkRepository(
            of(Mongo.UserOAuthLink, Mongo.UserOAuthLinkSchema),
        ),
        sessions: new Mongo.MongoOAuthLoginSessionRepository(
            of(Mongo.OAuthLoginSession, Mongo.OAuthLoginSessionSchema),
        ),
        apiKeys: new Mongo.MongoApiKeyRepository(
            of(Mongo.ApiKey, Mongo.ApiKeySchema),
        ),
    };
    await Promise.all(models.map((m) => m.init()));
    return {
        ...db,
        clear: () => Promise.all(models.map((m) => m.deleteMany({}))),
        close: () => connection.close(),
    };
}

/**
 * Real, disposable databases; see user-message.persistence.spec.ts of the
 * feedback service. The users of the given database are deleted.
 */
const databases: [
    string,
    string | undefined,
    (url: string) => Promise<TestDatabase>,
][] = [
    ['MariaDB', process.env.UBS_TEST_MARIADB_URL, openSql],
    ['MySQL', process.env.UBS_TEST_MYSQL_URL, openSql],
    ['Mongo', process.env.UBS_TEST_MONGO_URL, openMongo],
];

const MINUTE = 60_000;
const fromNow = (ms: number) => new Date(Date.now() + ms);

describe.each(databases)('users data in %s', (dbName, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    const sqlOnly = dbName === 'Mongo' ? it.skip : it;
    let db: TestDatabase;
    let service: UserService;
    let accounts: ServiceAccountService;
    let registration: UserRegisterService;
    const cache = new CacheManagerService();
    const email = { sendEmail: jest.fn() };

    beforeAll(async () => {
        jest.spyOn(console, 'warn').mockImplementation();
        jest.spyOn(UserService.prototype, 'initOperation').mockResolvedValue();
        db = await open(url);
        const common = new UserCommonService(db.users);
        service = new UserService(
            db.users,
            { emit: jest.fn() } as any,
            email as any,
            common,
            cache,
        );
        accounts = new ServiceAccountService(
            db.users,
            db.apiKeys,
            service,
            cache,
        );
        registration = new UserRegisterService(
            db.candidates,
            service,
            email as any,
            common,
        );
    });
    beforeEach(async () => {
        cache.clear();
        await db.clear();
    });
    afterAll(async () => {
        cache.clear();
        await db?.close();
        jest.restoreAllMocks();
    });

    const add = async (username: string, extra: object = {}) =>
        String(
            (
                await service.saveNewUser({
                    username,
                    primaryEmail: `${username}@example.com`,
                    password: 'pw',
                    name: 'Ayşe',
                    surname: 'Çelik',
                    localeCode: 'tr-tr',
                    active: true,
                    roles: ['EDITOR'],
                    ...extra,
                } as any)
            ).id,
        );

    describe('accounts', () => {
        it('signs in with the username or e-mail and the right password', async () => {
            const id = await add('kyle');
            for (const login of ['kyle', 'kyle@example.com']) {
                const user = await service.findUserWithPassword({
                    login,
                    password: 'pw',
                });
                expect(String(user.id)).toBe(id);
            }
            await expect(
                service.findUserWithPassword({ login: 'kyle', password: 'no' }),
            ).rejects.toThrow();
            await expect(
                service.findUserWithPassword({ login: 'kyl', password: 'pw' }),
            ).rejects.toThrow();
        });

        it('compares names and addresses exactly', async () => {
            await add('andre');
            for (const login of ['andré', 'ANDRE', 'andre%', '']) {
                expect(await db.users.findOneByLogin(login)).toBeNull();
                expect(
                    await db.users.findOneByEmail(login + '@example.com'),
                ).toBeNull();
                expect(await db.users.existsByUsername(login)).toBe(false);
            }
        });

        sqlOnly('finds nobody for missing or malformed values', async () => {
            await add('kyle');
            const { users } = db;
            for (const value of [
                undefined,
                null,
                {},
                { $ne: null },
                'x',
                "' OR 1=1 -- ",
            ] as any[]) {
                expect(await users.findById(value)).toBeNull();
                expect(await users.findOneByLogin(value)).toBeNull();
                expect(await users.findOneByEmail(value)).toBeNull();
                expect(await users.findByUsernameOrEmail(value, value)).toEqual(
                    [],
                );
                expect(await users.findServiceAccount(value)).toBeNull();
                expect(await users.hasRoleOrAdmin(value, 'EDITOR')).toBe(false);
                expect(await users.findTokenVersion(value)).toBeUndefined();
                expect(await users.incrementTokenVersion(value)).toBeNull();
                await users.deleteById(value);
            }
            expect(await users.count()).toBe(1);
            // A malformed id must not hide a user who has the address.
            expect(
                await users.findByEmailExcludingId('kyle@example.com', 'x'),
            ).toHaveLength(1);
        });

        it('refuses a used username or e-mail', async () => {
            await add('kyle');
            await expect(
                add('kyle', { primaryEmail: 'b@example.com' }),
            ).rejects.toBeDefined();
            await expect(
                add('other', { primaryEmail: 'kyle@example.com' }),
            ).rejects.toBeDefined();
            // Saved in lower case, so capitals must not get around the check.
            await expect(
                add('other', { primaryEmail: 'KYLE@example.com' }),
            ).rejects.toBeDefined();
            await expect(
                add('Kyle', { primaryEmail: 'b@example.com' }),
            ).rejects.toBeDefined();
            expect(
                await service
                    .findByEmailExcludeUserId(
                        'Kyle@Example.com',
                        'x'.repeat(24),
                    )
                    .catch(() => [1]),
            ).toHaveLength(1);
            const results = await Promise.allSettled([
                add('stan'),
                add('stan'),
            ]);
            expect(
                results.filter((r) => r.status === 'fulfilled'),
            ).toHaveLength(1);
        });

        it('edits every field and can empty them again', async () => {
            const id = await add('kyle');
            const full = await service.findById(id);
            await service.editUserFullInformation({
                ...full,
                _id: id,
                city: 'Ankara',
                webSites: ['https://a.example'],
                roles: ['A', 'B'],
            } as any);
            expect(await service.findById(id)).toMatchObject({
                city: 'Ankara',
                webSites: ['https://a.example'],
                roles: ['A', 'B'],
                name: 'Ayşe',
            });

            await service.editUserFullInformation({
                ...full,
                _id: id,
                city: undefined,
                webSites: undefined,
                roles: undefined,
            } as any);
            const emptied = (await db.users.findById(id))!;
            expect(emptied.city).toBeUndefined();
            expect([...emptied.roles]).toEqual([]);
            expect([...emptied.webSites]).toEqual([]);
        });

        it('refuses new usernames that look like an e-mail address', async () => {
            const full = {
                username: 'x@example.com',
                primaryEmail: 'x@y.z',
                password: 'p',
                name: 'N',
                surname: 'S',
            } as any;
            await expect(service.addUserFullInformation(full)).rejects.toThrow(
                'invalid-username',
            );
            const { registerId } = await registration.renewOrCheckOld();
            await expect(
                registration.register(
                    {
                        ...full,
                        username: 'kyle.gmail.com',
                        registerId: String(registerId),
                    },
                    '',
                ),
            ).rejects.toMatchObject({ key: 'invalid-username' });

            // Somebody who already has such a name can still be edited.
            const id = await add('old@example.com', {
                primaryEmail: 'old@example.com',
            });
            const old = await service.findById(id);
            await service.editUserFullInformation({
                ...old,
                _id: id,
                city: 'Ankara',
            } as any);
            expect((await service.findById(id)).city).toBe('Ankara');
            await expect(
                service.editUserFullInformation({
                    ...old,
                    _id: id,
                    username: 'new@example.com',
                } as any),
            ).rejects.toThrow('invalid-username');
        });

        it('adds and removes roles', async () => {
            const id = await add('kyle');
            await service.insertRole(id, 'EXTRA');
            expect(await db.users.hasRoleOrAdmin(id, 'EXTRA')).toBe(true);
            expect(await db.users.hasRoleOrAdmin(id, 'extra')).toBe(false);
            await service.removeRole(id, 'EXTRA');
            expect(await db.users.hasRoleOrAdmin(id, 'EXTRA')).toBe(false);
            await service.insertRole(id, 'ADMIN');
            expect(await db.users.hasRoleOrAdmin(id, 'ANYTHING')).toBe(true);
        });

        it('pages and lists users, oldest first', async () => {
            for (const name of ['c', 'a', 'b']) await add(name);
            const page = await service.fetchAllUsersPaginated({
                page: 1,
                size: 2,
            } as any);
            expect(page.content.map((u) => u!.username)).toEqual(['b']);
            expect(page.maxItemLength).toBe(3);
            expect(
                (await service.fetchAllUsers()).map((u) => u!.username),
            ).toEqual(['c', 'a', 'b']);
        });

        it('gives no access to suspended, inactive or deleted users', async () => {
            const id = await add('kyle');
            expect(await service.findUserAuthBackend(id)).toMatchObject({
                id,
                tokenVersion: 0,
                kind: 'HUMAN',
            });
            const user = (await db.users.findById(id))!;
            user.suspended = true;
            await db.users.save(user);
            expect(await service.findUserAuthBackend(id)).toBeNull();
            await service.deleteUser(id);
            expect(await db.users.findById(id)).toBeNull();
        });
    });

    describe('sessions', () => {
        it('gives every parallel revocation its own generation', async () => {
            const id = await add('kyle');
            const versions = await Promise.all(
                Array.from({ length: 5 }, () => service.revokeSessions(id)),
            );
            expect(versions.sort()).toEqual([1, 2, 3, 4, 5]);
            expect(await service.findTokenVersion(id)).toBe(5);
        });

        it('keeps a revocation and other changes when an older copy is saved', async () => {
            const id = await add('kyle');
            const stale = (await db.users.findById(id))!;
            await service.revokeSessions(id);
            await service.insertRole(id, 'NEW');

            stale.city = 'İzmir';
            await db.users.save(stale);
            const user = (await db.users.findById(id))!;
            expect(user.city).toBe('İzmir');
            expect(user.tokenVersion).toBe(1);
            expect([...user.roles]).toEqual(['EDITOR', 'NEW']);
        });

        it('does not bring a deleted user back', async () => {
            const id = await add('kyle');
            const stale = (await db.users.findById(id))!;
            await db.users.deleteById(id);
            stale.city = 'İzmir';
            await expect(db.users.save(stale)).rejects.toThrow();
            expect(await db.users.count()).toBe(0);
        });
    });

    describe('registration and requests', () => {
        it('registers and activates a user', async () => {
            const { registerId } = await registration.renewOrCheckOld();
            const form = {
                registerId: String(registerId),
                username: 'Kenny',
                primaryEmail: 'Kenny@example.com',
                password: 'pw',
                name: 'Kenny',
                surname: 'M',
                localeCode: 'en-us',
            } as any;
            await registration.register(form, 'https://x');
            const other = await registration.renewOrCheckOld();
            await expect(
                registration.register(
                    { ...form, registerId: String(other.registerId) },
                    '',
                ),
            ).rejects.toBeDefined();

            const { activationKey } =
                (await db.candidates.findById(registerId))!;
            await registration.enableUser(activationKey!);
            expect(
                await service.findUserWithPassword({
                    login: 'kenny',
                    password: 'pw',
                }),
            ).toBeTruthy();
            expect(await db.candidates.findById(registerId)).toBeNull();
            await expect(
                registration.enableUser(activationKey!),
            ).rejects.toThrow();
        });

        it('removes expired candidates only', async () => {
            const old = db.candidates.newModel();
            old.expireDate = fromNow(-MINUTE);
            const oldId = (await db.candidates.save(old))._id;
            const { registerId } = await registration.renewOrCheckOld();
            await registration.handleCron();
            expect(await db.candidates.findById(oldId)).toBeNull();
            expect(await db.candidates.findById(registerId)).not.toBeNull();
        });

        it('keeps password reset requests until they expire or are replaced', async () => {
            const now = new Date();
            const active = await db.resets.create('u1', fromNow(MINUTE));
            const expired = await db.resets.create('u2', fromNow(-MINUTE));
            expect(active._id).toMatch(/^[0-9a-f-]{36}$/);
            expect((await db.resets.findActive(active._id, now))!.userId).toBe(
                'u1',
            );
            expect(await db.resets.findActive(expired._id, now)).toBeNull();
            expect(await db.resets.findActive('x', now)).toBeNull();
            await db.resets.deleteExpiredOrForUser(now, undefined);
            expect(await db.resets.findActive(active._id, now)).not.toBeNull();
            await db.resets.deleteExpiredOrForUser(now, 'u1');
            expect(await db.resets.findActive(active._id, now)).toBeNull();
        });

        it('finds an e-mail change request only for its user', async () => {
            const model = db.emailChanges.newModel();
            Object.assign(model, {
                userId: 'u1',
                newEmail: 'n@example.com',
                code: 'hash',
                expireAfter: fromNow(MINUTE),
            });
            const { _id } = await db.emailChanges.save(model);
            expect(await db.emailChanges.findForUser(_id, 'u1')).toMatchObject({
                newEmail: 'n@example.com',
                code: 'hash',
            });
            expect(await db.emailChanges.findForUser(_id, 'u2')).toBeNull();
            await db.emailChanges.deleteExpired(fromNow(2 * MINUTE));
            expect(await db.emailChanges.findForUser(_id, 'u1')).toBeNull();
        });
    });

    describe('external sign-in', () => {
        const link = (userId: string, subject: string, linkedAt = new Date()) =>
            db.links.create({ userId, provider: 'google', subject, linkedAt });

        it('links a provider account to one user', async () => {
            const second = await link('u1', 's2', fromNow(MINUTE));
            const first = await link('u1', 's1');
            await expect(link('u2', 's1')).rejects.toBeDefined();
            expect(
                (await db.links.listForUser('u1')).map((l) => l.subject),
            ).toEqual(['s1', 's2']);
            expect(await db.links.countForUserExcept('u1', first._id)).toBe(1);
            expect(await db.links.findForUser(first._id, 'u2')).toBeNull();
            expect(
                await db.links.findByProviderSubject('google', 'S1'),
            ).toBeNull();

            first.lastLoginAt = new Date();
            await db.links.save(first);
            expect(
                (await db.links.findByProviderSubject('google', 's1'))!
                    .lastLoginAt,
            ).toEqual(first.lastLoginAt);
            await db.links.deleteById(second._id);
            expect(await db.links.listForUser('u1')).toHaveLength(1);
        });

        const session = (extra: object = {}) =>
            db.sessions.create({
                provider: 'google',
                subject: 's',
                email: 'a@example.com',
                existingUserId: 'u1',
                expireAfter: fromNow(MINUTE),
                ...extra,
            });

        it('counts parallel link attempts exactly', async () => {
            const { _id } = await session();
            const counts = await Promise.all(
                Array.from(
                    { length: 6 },
                    async () =>
                        (await db.sessions.incrementLinkAttempt(
                            _id,
                            new Date(),
                        ))!.linkAttempts,
                ),
            );
            expect(counts.sort()).toEqual([1, 2, 3, 4, 5, 6]);
        });

        it('accepts attempts only for active sessions of an existing user', async () => {
            const now = new Date();
            const fresh = await session({ existingUserId: undefined });
            const expired = await session({ expireAfter: fromNow(-MINUTE) });
            expect(await db.sessions.findActive(fresh._id, now)).toMatchObject({
                email: 'a@example.com',
                linkAttempts: 0,
            });
            expect(
                await db.sessions.incrementLinkAttempt(fresh._id, now),
            ).toBeNull();
            expect(
                await db.sessions.incrementLinkAttempt(expired._id, now),
            ).toBeNull();
            expect(await db.sessions.findActive(expired._id, now)).toBeNull();
            await db.sessions.deleteById(fresh._id);
            expect(await db.sessions.findActive(fresh._id, now)).toBeNull();
        });

        sqlOnly('erases expired sessions', async () => {
            const expired = await session({ expireAfter: fromNow(-MINUTE) });
            const active = await session();
            await (
                db.sessions as Sql.SqlOAuthLoginSessionRepository
            ).deleteExpired();
            const longAgo = new Date(0);
            expect(
                await db.sessions.findActive(expired._id, longAgo),
            ).toBeNull();
            expect(
                await db.sessions.findActive(active._id, longAgo),
            ).not.toBeNull();
        });
    });

    describe('API keys', () => {
        const hashOf = async (accountId: string) =>
            (await db.apiKeys.listForUser(accountId))[0].keyHash;
        const newKey = async (extra: object = {}) => {
            const account = await accounts.create({ name: 'Fatura Botu' });
            const key = await accounts.createKey(
                account.id,
                {
                    name: 'k',
                    scopes: ['postral.invoice:read'],
                    ...extra,
                } as any,
                { id: 'admin' } as any,
            );
            return { account, key, hash: await hashOf(account.id) };
        };

        it('resolves a key to its account until it is revoked', async () => {
            const { account, key, hash } = await newKey();
            expect(await accounts.verifyKeyHash(hash)).toMatchObject({
                id: account.id,
                kind: 'SERVICE',
                apiKey: { id: key.id, scopes: ['postral.invoice:read'] },
            });
            const revoked = await accounts.revokeKey(account.id, key.id);
            expect(revoked.revokedAt).toBeInstanceOf(Date);
            expect(await accounts.verifyKeyHash(hash)).toBeNull();
            // The first revocation time is kept.
            const again = await accounts.revokeKey(account.id, key.id);
            expect(again.revokedAt).toEqual(revoked.revokedAt);
        });

        it('rejects keys that expired or belong to a suspended account', async () => {
            const { account, hash } = await newKey({
                expiresAt: fromNow(MINUTE),
            });
            expect(
                await db.apiKeys.findActiveByHash(hash, new Date()),
            ).not.toBeNull();
            expect(
                await db.apiKeys.findActiveByHash(hash, fromNow(2 * MINUTE)),
            ).toBeNull();
            await accounts.setSuspended(account.id, true);
            expect(await accounts.verifyKeyHash(hash)).toBeNull();
        });

        it('does not revoke a key through another account', async () => {
            const { key, hash } = await newKey();
            const other = await accounts.create({ name: 'Other' });
            await expect(accounts.revokeKey(other.id, key.id)).rejects.toThrow(
                'not-found',
            );
            await expect(accounts.revokeKey(other.id, 'x')).rejects.toThrow(
                'not-found',
            );
            expect(
                await db.apiKeys.findActiveByHash(hash, new Date()),
            ).not.toBeNull();
        });

        it('updates the last use only when it is stale', async () => {
            const { account, key } = await newKey();
            const lastUse = async () =>
                (await db.apiKeys.listForUser(account.id))[0].lastUsedAt;
            const first = new Date('2026-01-01T00:00:00.000Z');
            const later = new Date('2026-01-01T00:00:30.000Z');
            await db.apiKeys.touch(key.id, first, first);
            expect(await lastUse()).toEqual(first);
            await db.apiKeys.touch(
                key.id,
                later,
                new Date(first.getTime() - 1),
            );
            expect(await lastUse()).toEqual(first);
            await db.apiKeys.touch(key.id, later, first);
            expect(await lastUse()).toEqual(later);
        });

        it('keeps service accounts out of the password login', async () => {
            const account = await accounts.create({ name: 'Bot' });
            expect(await db.users.findOneByLogin(account.username)).toBeNull();
            expect((await accounts.list()).map((a) => a.id)).toEqual([
                account.id,
            ]);
            const id = await add('kyle');
            expect(await db.users.findServiceAccount(id)).toBeNull();
        });
    });
});
