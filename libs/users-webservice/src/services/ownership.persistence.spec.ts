import { randomUUID } from 'crypto';
import { Capability } from '@ubs-platform/users-common';
import {
    UniqueConstraintError,
    type IEntityOwnershipGroupInvitationRepository,
    type IEntityOwnershipGroupRepository,
    type IEntityOwnershipRepository,
} from '@ubs-platform/users-repository';
import * as Mongo from '@ubs-platform/users-entity-mongo';
import * as Sql from '@ubs-platform/users-entity-sql';
import { createConnection } from 'mongoose';
import { DataSource } from 'typeorm';
import { EntityOwnershipGroupMapper } from '../mapper/entity-ownership-group.mapper';
import { EntityOwnershipMapper } from '../mapper/entity-ownership.mapper';
import { EntityOwnershipGroupService } from './entity-ownership-group.service';
import { EntityOwnershipService } from './entity-ownership.service';
import type { UserService } from './user.service';

interface TestDatabase {
    ownerships: IEntityOwnershipRepository;
    groups: IEntityOwnershipGroupRepository;
    invitations: IEntityOwnershipGroupInvitationRepository;
    /** Member rows without an owner; always 0 in Mongo. */
    orphans: () => Promise<number>;
    clear: () => Promise<unknown>;
    close: () => Promise<unknown>;
}

// users.persistence.spec.ts may run at the same time, so its tables are left out.
const ENTITIES = [
    Sql.EntityOwnershipEntity,
    Sql.EntityOwnershipUserEntity,
    Sql.EntityOwnershipGroupEntity,
    Sql.EntityOwnershipGroupMemberEntity,
    Sql.EntityOwnershipGroupInvitationEntity,
];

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
        ownerships: new Sql.SqlEntityOwnershipRepository(
            of(Sql.EntityOwnershipEntity),
        ),
        groups: new Sql.SqlEntityOwnershipGroupRepository(
            of(Sql.EntityOwnershipGroupEntity),
        ),
        invitations: new Sql.SqlEntityOwnershipGroupInvitationRepository(
            of(Sql.EntityOwnershipGroupInvitationEntity),
        ),
        orphans: async () => {
            const [a] = await source.query(
                'SELECT COUNT(*) n FROM ubs_entity_ownership_user WHERE ownershipId NOT IN (SELECT id FROM ubs_entity_ownership)',
            );
            const [b] = await source.query(
                'SELECT COUNT(*) n FROM ubs_entity_ownership_group_member WHERE groupId NOT IN (SELECT id FROM ubs_entity_ownership_group)',
            );
            return Number(a.n) + Number(b.n);
        },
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
        ownerships: new Mongo.MongoEntityOwnershipRepository(
            of(Mongo.EntityOwnership, Mongo.EntityOwnershipSchema),
        ),
        groups: new Mongo.MongoEntityOwnershipGroupRepository(
            of(Mongo.EntityOwnershipGroup, Mongo.EntityOwnershipGroupSchema),
        ),
        invitations: new Mongo.MongoEntityOwnershipGroupInvitationRepository(
            of(
                Mongo.EntityOwnershipGroupInvitation,
                Mongo.EntityOwnershipGroupInvitationSchema,
            ),
        ),
    };
    await Promise.all(models.map((m) => m.init()));
    return {
        ...db,
        orphans: async () => 0,
        clear: () => Promise.all(models.map((m) => m.deleteMany({}))),
        close: () => connection.close(),
    };
}

/** See users.persistence.spec.ts; the data of the given databases is deleted. */
const databases: [
    string,
    string | undefined,
    (url: string) => Promise<TestDatabase>,
][] = [
    ['MariaDB', process.env.UBS_TEST_MARIADB_URL, openSql],
    ['MySQL', process.env.UBS_TEST_MYSQL_URL, openSql],
    ['Mongo', process.env.UBS_TEST_MONGO_URL, openMongo],
];

const { OWNER, VIEW, EDIT, ADD } = Capability;
const TYPE = { entityGroup: 'LOTUS', entityName: 'BOOK' };
const book = (entityId: string) => ({ ...TYPE, entityId });
const sorted = (list: string[]) => [...list].sort();

describe.each(databases)('ownerships in %s', (dbName, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    const sqlOnly = dbName === 'Mongo' ? it.skip : it;
    let db: TestDatabase;
    const people = new Map<string, any>();
    const users = {
        findById: async (id: string) => people.get(id),
        findUserAuthBackend: async (id: string) => people.get(id),
        findUserByLogin: async ({ login }: { login: string }) =>
            [...people.values()].find(
                (p) => p.name === login || p.primaryEmail === login,
            ),
    } as unknown as UserService;
    let service: EntityOwnershipService;
    let teams: EntityOwnershipGroupService;
    const email = { sendEmail: jest.fn() } as any;

    beforeAll(async () => {
        db = await open(url);
        service = new EntityOwnershipService(
            db.ownerships,
            db.groups,
            users,
            new EntityOwnershipMapper(db.ownerships),
        );
        teams = new EntityOwnershipGroupService(
            db.groups,
            db.invitations,
            new EntityOwnershipGroupMapper(db.groups, users),
            users,
            email,
            db.ownerships,
        );
        await teams.onModuleInit();
        await service.onModuleInit();
    });
    beforeEach(async () => {
        people.clear();
        await db.clear();
    });
    afterEach(async () => expect(await db.orphans()).toBe(0));
    afterAll(async () => {
        await db?.close();
    });

    const own = (
        entityId: string,
        userCapabilities: object[],
        extra: object = {},
    ) =>
        service.insert({
            ...book(entityId),
            userCapabilities,
            overriderRoles: [],
            ...extra,
        } as any);
    const usersOf = async (entityId: string) =>
        (await db.ownerships.findOneByIdentity(
            book(entityId),
        ))!.userCapabilities.map((u) => [u.userId, [...u.capabilities]]);
    const addUser = async (name: string) => {
        const id = randomUUID();
        const user = {
            id,
            name,
            surname: 'S',
            primaryEmail: `${name}@example.com`,
            roles: [],
        } as any;
        people.set(id, user);
        return user;
    };
    const entityCapability = (...capabilities: number[]) => ({
        ...TYPE,
        capabilities,
    });
    const newTeam = async (owner: any, ...capabilities: number[]) =>
        (
            await teams.createGroup(
                {
                    name: 'Team',
                    description: 'd',
                    initialUserEntityCapabilities: [
                        entityCapability(...capabilities),
                    ],
                } as any,
                owner.id,
            )
        ).id!;
    const membersOf = async (id: string) =>
        (await teams.fetchUsersInGroup(id)).map((m) => m.userId);

    describe('entities', () => {
        it('stores, edits and deletes an ownership', async () => {
            await own(
                '1',
                [
                    { userId: 'u1', capabilities: [OWNER] },
                    { userId: 'u2', capabilities: [VIEW, EDIT] },
                ],
                { overriderRoles: ['MOD'] },
            );
            const [found] = await service.search(book('1') as any);
            expect(found).toMatchObject({
                ...book('1'),
                overriderRoles: ['MOD'],
            });
            expect(await usersOf('1')).toEqual([
                ['u1', [OWNER]],
                ['u2', [VIEW, EDIT]],
            ]);

            await service.edit({
                ...book('1'),
                userCapabilities: [{ userId: 'u3', capabilities: [OWNER] }],
            } as any);
            expect(await usersOf('1')).toEqual([['u3', [OWNER]]]);
            await own('1', []); // an existing one is edited
            expect(await usersOf('1')).toEqual([]);

            await service.deleteOwnership(book('1') as any);
            expect(await service.search(TYPE as any)).toEqual([]);
        });

        it('finds a user by its capabilities', async () => {
            await own('1', [{ userId: 'u1', capabilities: [VIEW] }]);
            await own('2', [{ userId: 'u1', capabilities: [VIEW, EDIT] }]);
            await own('3', [
                { userId: 'u2', capabilities: [VIEW, EDIT] },
                { userId: 'u1', capabilities: [ADD] },
            ]);
            const ids = async (requestedCapabilities?: number[][]) =>
                sorted(
                    await service.searchEntityIdsV2({
                        ...TYPE,
                        userId: 'u1',
                        requestedCapabilities,
                    } as any),
                );
            expect(await ids()).toEqual(['1', '2', '3']);
            expect(await ids([])).toEqual(['1', '2', '3']);
            expect(await ids([[], [OWNER]])).toEqual(['1', '2', '3']);
            expect(await ids([[VIEW]])).toEqual(['1', '2']);
            expect(await ids([[EDIT, VIEW]])).toEqual(['2']);
            expect(await ids([[VIEW, EDIT], [ADD]])).toEqual(['2', '3']);
            expect(await ids([[OWNER]])).toEqual([]);
            expect(
                await service.searchEntityIdsV2({
                    ...TYPE,
                    userId: 'U1',
                } as any),
            ).toEqual([]);
        });

        it('pages from new to old, without repeating an entity', async () => {
            const owner = await addUser('owner');
            const team = await newTeam(owner, VIEW);
            for (let i = 0; i < 5; i++) {
                // Reachable both directly and through the team.
                await own(
                    String(i),
                    [{ userId: owner.id, capabilities: [VIEW] }],
                    { entityOwnershipGroupId: team },
                );
            }
            const page = (n: number) =>
                service.searchEntityIdsPagedV2({
                    ...TYPE,
                    userId: owner.id,
                    page: n,
                    size: 2,
                } as any);
            const pages = [await page(0), await page(1), await page(2)];
            expect(pages.map((p) => p.content)).toEqual([
                ['4', '3'],
                ['2', '1'],
                ['0'],
            ]);
            expect(pages[2]).toMatchObject({
                maxItemLength: 5,
                lastPage: true,
            });
        });

        sqlOnly('treats values as text, not as conditions', async () => {
            await own('1', [{ userId: 'u1', capabilities: [OWNER] }]);
            for (const userId of [
                "' OR 1=1 -- ",
                '%',
                { $ne: null },
                { id: 1 },
                ['u1', 'x'],
            ] as any[]) {
                const found = await service
                    .searchEntityIdsV2({ ...TYPE, userId } as any)
                    .catch(() => []);
                expect(found).toEqual([]);
            }
        });

        it('changes one user without touching the others, also in parallel', async () => {
            await own('1', [{ userId: 'u0', capabilities: [OWNER] }]);
            await Promise.all(
                [1, 2, 3, 4, 5, 6].map((i) =>
                    service.insertUserCapability({
                        ...book('1'),
                        userId: `u${i}`,
                        capabilities: [VIEW],
                    } as any),
                ),
            );
            await service.insertUserCapability({
                ...book('1'),
                userId: 'u1',
                capabilities: [EDIT],
            } as any);
            await service.removeUserCapability({
                ...book('1'),
                userId: 'u2',
            } as any);
            const found = await usersOf('1');
            expect(found).toHaveLength(6);
            expect(found).toContainEqual(['u0', [OWNER]]);
            expect(found).toContainEqual(['u1', [EDIT]]);
            expect(
                await db.ownerships.setUserCapabilities(book('missing'), 'u1', [
                    VIEW,
                ]),
            ).toBe(false);
        });

        sqlOnly(
            'adds a user once when the same one is added in parallel',
            async () => {
                await own('1', []);
                await Promise.all(
                    Array.from({ length: 6 }, () =>
                        service.insertUserCapability({
                            ...book('1'),
                            userId: 'u1',
                            capabilities: [VIEW],
                        } as any),
                    ),
                );
                expect(await usersOf('1')).toEqual([['u1', [VIEW]]]);
            },
        );

        it('gives an entity to one team only, also in parallel', async () => {
            const ensure = (entityOwnershipGroupId: string) =>
                service.ensureTeamOwnership({
                    ...book('1'),
                    entityOwnershipGroupId,
                    userCapabilities: [],
                    overriderRoles: ['ADMIN'],
                } as any);
            await Promise.all(Array.from({ length: 6 }, () => ensure('t1')));
            await expect(ensure('t2')).rejects.toThrow('different owner');
            expect(await service.search(TYPE as any)).toHaveLength(1);
            expect(await service.hasOwnershipsByEogId('t1')).toBe(true);
            expect(await service.hasOwnershipsByEogId('t2')).toBe(false);
        });

        sqlOnly('does not bring a deleted ownership back', async () => {
            await own('1', [{ userId: 'u1', capabilities: [OWNER] }]);
            const stale = (await db.ownerships.findOneByIdentity(book('1')))!;
            await service.deleteOwnership(book('1') as any);
            stale.userCapabilities = [{ userId: 'u2', capabilities: [OWNER] }];
            await expect(db.ownerships.save(stale)).rejects.toThrow(
                'no longer exists',
            );
        });
    });

    describe('teams', () => {
        it('gives access through the same membership entry only', async () => {
            const [owner, other] = [
                await addUser('owner'),
                await addUser('other'),
            ];
            const team = await newTeam(owner, VIEW, EDIT);
            await teams.addUserCapability(team, {
                userId: other.id,
                groupCapabilities: [],
                entityCapabilities: [entityCapability(VIEW)],
            } as any);
            await own('1', [], { entityOwnershipGroupId: team });
            const can = async (user: any, capability: number, type = TYPE) =>
                !!(await service.findUserCapabilityV2(
                    {
                        ...type,
                        entityId: '1',
                        userId: user.id,
                        requestedCapabilities: [[capability]],
                    } as any,
                    { roleOverride: false },
                ));
            expect(await can(owner, EDIT)).toBe(true);
            expect(await can(other, VIEW)).toBe(true);
            expect(await can(other, EDIT)).toBe(false);
            const ids = (user: any, capability: number, extra: object = {}) =>
                service.searchEntityIdsV2({
                    ...TYPE,
                    userId: user.id,
                    requestedCapabilities: [[capability]],
                    ...extra,
                } as any);
            expect(await ids(other, VIEW)).toEqual(['1']);
            expect(await ids(other, EDIT)).toEqual([]);
            expect(
                await ids(owner, EDIT, { entityOwnershipGroupId: team }),
            ).toEqual(['1']);
            expect(
                await ids(owner, EDIT, { entityOwnershipGroupId: 'x' }),
            ).toEqual([]);
            expect(await ids(owner, EDIT, { entityName: 'EXAM' })).toEqual([]);
        });

        it('creates one team for one creation key', async () => {
            const owner = await addUser('owner');
            const dto = {
                name: 'T',
                description: 'd',
                creationKey: 'k',
                initialUserEntityCapabilities: [],
            } as any;
            const created = await Promise.all(
                Array.from({ length: 5 }, () =>
                    teams.createGroup(dto, owner.id),
                ),
            );
            expect(new Set(created.map((t) => t.id)).size).toBe(1);
            await expect(
                teams.createGroup({ ...dto, name: 'other' }, owner.id),
            ).rejects.toThrow('different input');
            // Teams without a key do not conflict.
            await newTeam(owner);
            await newTeam(owner);
            expect(await teams.searchAll()).toHaveLength(3);
            const model = db.groups.newModel({
                creationKey: 'x',
                userCapabilities: [],
            });
            await db.groups.save(model);
            await expect(
                db.groups.save(
                    db.groups.newModel({
                        creationKey: 'x',
                        userCapabilities: [],
                    }),
                ),
            ).rejects.toBeInstanceOf(UniqueConstraintError);
        });

        it('keeps members who join in parallel', async () => {
            const owner = await addUser('owner');
            const team = await newTeam(owner, VIEW);
            const joining = await Promise.all(
                ['a', 'b', 'c', 'd', 'e'].map(addUser),
            );
            await Promise.all(
                joining.map((p) =>
                    teams.addUserCapability(team, {
                        userId: p.id,
                        groupCapabilities: [VIEW],
                        entityCapabilities: [],
                    } as any),
                ),
            );
            expect(sorted(await membersOf(team))).toEqual(
                sorted([owner, ...joining].map((p) => p.id)),
            );
            await teams.editMeta({
                id: team,
                name: 'New',
                description: '',
            } as any);
            expect(await membersOf(team)).toHaveLength(6);
            expect(await teams.getByIdPublic(team)).toMatchObject({
                name: 'New',
            });
        });

        sqlOnly(
            'adds a member once when the same one joins in parallel',
            async () => {
                const [owner, a] = [await addUser('owner'), await addUser('a')];
                const team = await newTeam(owner);
                await Promise.all(
                    Array.from({ length: 5 }, () =>
                        teams.addUserCapability(team, {
                            userId: a.id,
                            groupCapabilities: [VIEW],
                            entityCapabilities: [],
                        } as any),
                    ),
                );
                expect(await membersOf(team)).toEqual([owner.id, a.id]);
            },
        );

        it('never loses the last owner to parallel removals', async () => {
            const [a, b] = [await addUser('a'), await addUser('b')];
            for (let round = 0; round < 5; round++) {
                const team = await newTeam(a);
                await teams.addUserCapability(team, {
                    userId: b.id,
                    groupCapabilities: [OWNER],
                    entityCapabilities: [],
                } as any);
                const results = await Promise.allSettled([
                    teams.removeUserCapability(team, a.id, b),
                    teams.removeUserCapability(team, b.id, a),
                ]);
                expect(
                    results.filter((r) => r.status === 'fulfilled'),
                ).toHaveLength(1);
                expect(await membersOf(team)).toHaveLength(1);
            }
        });

        it('refuses a member change based on an older copy', async () => {
            const [owner, a, b] = [
                await addUser('owner'),
                await addUser('a'),
                await addUser('b'),
            ];
            const team = await newTeam(owner, VIEW);
            const join = (user: any) =>
                teams.addUserCapability(team, {
                    userId: user.id,
                    groupCapabilities: [VIEW],
                    entityCapabilities: [],
                } as any);
            await join(a);
            const stale = (await db.groups.findById(team))!;
            await join(b);
            stale.userCapabilities = stale.userCapabilities.filter(
                (m) => m.userId !== a.id,
            );
            expect(await db.groups.saveMembersIfUnchanged(stale)).toBe(false);
            expect(await membersOf(team)).toHaveLength(3);

            await teams.updateUserCapability(
                team,
                {
                    userId: a.id,
                    groupCapabilities: [EDIT],
                    entityCapabilities: [entityCapability(ADD)],
                } as any,
                owner,
            );
            const members = await teams.fetchUsersInGroup(team);
            expect(members.map((m) => m.userId)).toEqual([
                owner.id,
                a.id,
                b.id,
            ]);
            expect(members[1]).toMatchObject({
                groupCapabilities: [EDIT],
                entityCapabilities: [entityCapability(ADD)],
                userFullName: 'a S',
            });
            expect(
                await teams.hasUserGroupCapability({
                    entityOwnershipGroupId: team,
                    userId: a.id,
                    requestedCapabilities: [[OWNER], [EDIT]],
                } as any),
            ).toBe(true);
            expect(
                await teams.hasUserGroupCapability({
                    entityOwnershipGroupId: team,
                    userId: b.id,
                    requestedCapabilities: [[EDIT]],
                } as any),
            ).toBe(false);
        });

        sqlOnly(
            'can change the members twice with the same model',
            async () => {
                const [owner, a] = [await addUser('owner'), await addUser('a')];
                const model = db.groups.newModel({
                    name: 'T',
                    userCapabilities: [
                        {
                            userId: owner.id,
                            groupCapabilities: [OWNER],
                            entityCapabilities: [],
                        },
                    ],
                });
                await db.groups.save(model);
                model.userCapabilities[0].groupCapabilities = [OWNER, VIEW];
                expect(await db.groups.saveMembersIfUnchanged(model)).toBe(
                    true,
                );
                await teams.addUserCapability(String(model._id), {
                    userId: a.id,
                    groupCapabilities: [],
                    entityCapabilities: [],
                } as any);
                model.name = 'T2';
                await db.groups.save(model); // must not write the older version number
                expect(await db.groups.saveMembersIfUnchanged(model)).toBe(
                    false,
                );
                expect(await membersOf(String(model._id))).toHaveLength(2);
            },
        );

        it('searches teams', async () => {
            const [owner, a] = [await addUser('owner'), await addUser('a')];
            for (const name of ['Alfa 100%', 'beta', 'Gamma']) {
                await teams.createGroup(
                    {
                        name,
                        description: `about ${name}`,
                        initialUserEntityCapabilities: [],
                    } as any,
                    owner.id,
                );
            }
            await newTeam(a);
            const names = async (q: object) =>
                (await teams.searchAll(q as any)).map((t) => t.name);
            expect(await names({ name: 'ALFA' })).toEqual(['Alfa 100%']);
            expect(await names({ name: '%' })).toEqual(['Alfa 100%']);
            expect(await names({ name: '.*' })).toEqual([]);
            expect(
                await names({ description: 'about', memberUserId: a.id }),
            ).toEqual([]);
            expect(
                await names({
                    memberUserId: owner.id,
                    sortBy: 'name',
                    sortRotation: 'desc',
                }),
            ).toEqual(
                dbName === 'Mongo'
                    ? ['beta', 'Gamma', 'Alfa 100%']
                    : ['Gamma', 'beta', 'Alfa 100%'],
            );
            const page = await teams.searchPagination({
                memberUserId: owner.id,
                page: 1,
                size: 2,
            } as any);
            expect(page.content).toHaveLength(1);
            expect(page.maxItemLength).toBe(3);
            expect(await teams.findGroupsUserIn([a.id, owner.id])).toHaveLength(
                4,
            );
            expect(await teams.findGroupsUserIn([])).toEqual([]);
            expect(
                await teams.searchByUserId(owner.id, [[OWNER]]),
            ).toHaveLength(3);
            expect(await teams.searchByUserId(owner.id, [[EDIT]])).toEqual([]);
        });

        it('matches requested group capabilities against the queried member only', async () => {
            const [owner, member] = [
                await addUser('owner'),
                await addUser('member'),
            ];
            const team = await newTeam(owner);
            await teams.addUserCapability(team, {
                userId: member.id,
                groupCapabilities: [VIEW],
                entityCapabilities: [],
            } as any);

            expect(await teams.searchByUserId(member.id)).toHaveLength(1);
            expect(
                await teams.searchByUserId(member.id, [[VIEW]]),
            ).toHaveLength(1);
            expect(await teams.searchByUserId(member.id, [[OWNER]])).toEqual(
                [],
            );
            expect(await teams.searchByUserId(member.id, [[]])).toEqual([]);
            expect(
                await teams.searchByUserId(owner.id, [[OWNER]]),
            ).toHaveLength(1);
            expect(await teams.searchByUserId(owner.id, [[VIEW]])).toEqual([]);
        });

        it('deletes a team with its members', async () => {
            const owner = await addUser('owner');
            const team = await newTeam(owner, VIEW);
            await teams.deleteGroup(team);
            await expect(teams.getByIdPublic(team)).rejects.toThrow();
            await expect(teams.getByIdPublic('x')).rejects.toThrow();
            expect(await db.groups.findByIdOrNull('x')).toBeNull();
            expect(await teams.findGroupsUserIn([owner.id])).toEqual([]);
        });
    });

    describe('invitations', () => {
        const invite = (team: string, login: string, by: any) =>
            teams.addUserCapabilityInvite(
                team,
                {
                    userLogin: login,
                    capabilities: [VIEW],
                    entityCapabilities: [entityCapability(VIEW)],
                } as any,
                by,
            );

        it('joins the invited user, who then loses the direct access', async () => {
            const [owner, a] = [await addUser('owner'), await addUser('a')];
            const team = await newTeam(owner, VIEW);
            await own(
                '1',
                [
                    { userId: a.id, capabilities: [EDIT] },
                    { userId: 'z', capabilities: [EDIT] },
                ],
                { entityOwnershipGroupId: team },
            );
            await own('2', [{ userId: a.id, capabilities: [EDIT] }]);
            await invite(team, 'a', owner);
            await invite(team, 'a@example.com', owner);
            const [invitation, ...rest] =
                await teams.fetchCurrentUserInvitations(a.id);
            expect(rest).toEqual([]);
            expect(invitation).toMatchObject({
                eogName: 'Team',
                groupCapabilities: [VIEW],
                invitedByUserName: 'owner S',
            });
            expect(
                await teams.fetchUserCapabilityInvitations(team),
            ).toHaveLength(1);

            const id = String((invitation as any).invitationId);
            await expect(
                teams.addUserCapabilityAcceptInvite(id, owner),
            ).rejects.toThrow();
            await teams.addUserCapabilityAcceptInvite(id, a);
            expect(await membersOf(team)).toEqual([owner.id, a.id]);
            expect(await teams.fetchCurrentUserInvitations(a.id)).toEqual([]);
            expect(await usersOf('1')).toEqual([['z', [EDIT]]]);
            expect(await usersOf('2')).toEqual([[a.id, [EDIT]]]);
        });

        it('lets only the invited user refuse', async () => {
            const [owner, a] = [await addUser('owner'), await addUser('a')];
            const team = await newTeam(owner);
            await invite(team, 'a', owner);
            const [{ invitationId }] = (await teams.fetchCurrentUserInvitations(
                a.id,
            )) as any[];
            await teams.refuseUserCapabilityInvite(String(invitationId), owner);
            expect(await teams.fetchCurrentUserInvitations(a.id)).toHaveLength(
                1,
            );
            await teams.refuseUserCapabilityInvite(String(invitationId), a);
            expect(await teams.fetchCurrentUserInvitations(a.id)).toEqual([]);
        });
    });
});
