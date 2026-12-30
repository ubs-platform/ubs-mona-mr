import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    isDuplicateKeyError,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IEntityOwnershipModel,
    IEntityOwnershipRepository,
    IUserCapability,
    OwnershipIdentity,
    OwnershipQuery,
} from '@ubs-platform/users-repository';
import {
    EntityManager,
    Equal,
    FindOptionsWhere,
    In,
    IsNull,
    Repository,
    SelectQueryBuilder,
} from 'typeorm';
import {
    EntityOwnershipEntity,
    EntityOwnershipUserEntity,
} from './ownership.entities';

const USERS = 'ubs_entity_ownership_user';
const OWNERSHIPS = 'ubs_entity_ownership';

/** Null and undefined mean "has none", as in Mongo. */
function equals(value: unknown) {
    return value == null ? IsNull() : Equal(String(value));
}

function whereIdentity(
    i: OwnershipIdentity,
): FindOptionsWhere<EntityOwnershipEntity> {
    return {
        entityGroup: equals(i.entityGroup),
        entityName: equals(i.entityName),
        entityId: equals(i.entityId),
    };
}

function plainUsers(users?: IUserCapability[]): IUserCapability[] {
    return (users ?? []).map((u) => ({
        userId: u.userId,
        capabilities: [...(u.capabilities ?? [])],
    }));
}

@Injectable()
export class SqlEntityOwnershipRepository
    extends TypeormRepositoryWrap<EntityOwnershipEntity>
    implements IEntityOwnershipRepository
{
    /** The users of each model as they were loaded, to notice changes. */
    private readonly loadedUsers = new WeakMap<EntityOwnershipEntity, string>();

    constructor(
        @InjectRepository(EntityOwnershipEntity)
        repository: Repository<EntityOwnershipEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'ASC' } });
    }

    async findMany(query: OwnershipQuery): Promise<EntityOwnershipEntity[]> {
        const found = await this.select(query)
            .orderBy('o.createdAt', 'ASC')
            .addOrderBy('o.id', 'ASC')
            .getMany();
        return this.withUsers(found);
    }

    async findEntityIds(query: OwnershipQuery): Promise<string[]> {
        const found = await this.select(query)
            .select(['o.id', 'o.entityId'])
            .orderBy('o.createdAt', 'ASC')
            .addOrderBy('o.id', 'ASC')
            .getMany();
        return found.map((o) => String(o.entityId));
    }

    async findEntityIdsPage(query: OwnershipQuery, page: number, size: number) {
        const [found, total] = await Promise.all([
            this.select(query)
                .select(['o.id', 'o.entityId'])
                .orderBy('o.createdAt', 'DESC')
                .addOrderBy('o.id', 'DESC')
                .offset(page * size)
                .limit(size)
                .getMany(),
            this.select(query).getCount(),
        ]);
        return { ids: found.map((o) => String(o.entityId)), total };
    }

    async findOneByIdentity(
        identity: OwnershipIdentity,
    ): Promise<EntityOwnershipEntity | null> {
        const found = await this.repository.findOneBy(whereIdentity(identity));
        return found && (await this.withUsers([found]))[0];
    }

    async existsForGroup(entityOwnershipGroupId: string): Promise<boolean> {
        return this.repository.existsBy({
            entityOwnershipGroupId: equals(entityOwnershipGroupId),
        });
    }

    /** String capabilities were never stored in SQL. */
    async findWithLegacyCapabilities(): Promise<EntityOwnershipEntity[]> {
        return [];
    }

    newModel(fields: Partial<IEntityOwnershipModel>): EntityOwnershipEntity {
        const model = this.repository.create({
            entityGroup: fields.entityGroup,
            entityName: fields.entityName,
            entityId: fields.entityId,
            entityOwnershipGroupId: fields.entityOwnershipGroupId,
            overriderRoles: [...(fields.overriderRoles ?? [])],
        });
        model.userCapabilities = plainUsers(fields.userCapabilities);
        return model;
    }

    async save(model: IEntityOwnershipModel): Promise<EntityOwnershipEntity> {
        const ownership = model as EntityOwnershipEntity;
        const users = plainUsers(ownership.userCapabilities);
        await this.repository.manager.transaction(async (manager) => {
            await this.saveModel(ownership, manager);
            if (JSON.stringify(users) === this.loadedUsers.get(ownership))
                return;
            if (!(await this.lock(manager, { id: ownership.id }))) {
                throw new Error('The record no longer exists');
            }
            await manager.delete(EntityOwnershipUserEntity, {
                ownershipId: ownership.id,
            });
            await this.insertUsers(manager, ownership.id, users);
        });
        return this.remember(ownership, users);
    }

    async insertIfMissing(
        identity: Required<OwnershipIdentity>,
        fields: Partial<IEntityOwnershipModel>,
    ): Promise<void> {
        // Without this every repeated call would use the error path.
        if (await this.repository.existsBy(whereIdentity(identity))) return;
        try {
            await this.save(this.newModel({ ...fields, ...identity }));
        } catch (error: unknown) {
            if (!isDuplicateKeyError(error)) throw error;
        }
    }

    async setUserCapabilities(
        identity: OwnershipIdentity,
        userId: string,
        capabilities: number[],
    ): Promise<boolean> {
        return this.repository.manager.transaction(async (manager) => {
            const ownership = await this.lock(manager, whereIdentity(identity));
            if (!ownership) return false;
            const row = {
                ownershipId: ownership.id,
                userId: equals(userId),
            };
            if (await manager.existsBy(EntityOwnershipUserEntity, row)) {
                await manager.update(EntityOwnershipUserEntity, row, {
                    capabilities: capabilities ?? [],
                });
            } else {
                await this.insertUsers(manager, ownership.id, [
                    { userId, capabilities },
                ]);
            }
            return true;
        });
    }

    async removeUser(
        identity: OwnershipIdentity,
        userId: string,
    ): Promise<void> {
        await this.repository.manager.transaction(async (manager) => {
            const ownership = await this.lock(manager, whereIdentity(identity));
            if (!ownership) return;
            await manager.delete(EntityOwnershipUserEntity, {
                ownershipId: ownership.id,
                userId: equals(userId),
            });
        });
    }

    async removeUserFromGroupOwnerships(
        entityOwnershipGroupId: string,
        userId: string,
    ): Promise<void> {
        if (!entityOwnershipGroupId || !userId) return;
        await this.repository.manager.transaction(async (manager) => {
            const ownerships = await manager.find(EntityOwnershipEntity, {
                select: { id: true },
                where: {
                    entityOwnershipGroupId: equals(entityOwnershipGroupId),
                },
                // The same order everywhere, so two calls cannot deadlock.
                order: { id: 'ASC' },
                lock: { mode: 'pessimistic_write' },
            });
            if (!ownerships.length) return;
            await manager.delete(EntityOwnershipUserEntity, {
                ownershipId: In(ownerships.map((o) => o.id)),
                userId: equals(userId),
            });
        });
    }

    async deleteByIdentity(identity: OwnershipIdentity): Promise<void> {
        await this.repository.manager.transaction(async (manager) => {
            const ownership = await this.lock(manager, whereIdentity(identity));
            if (!ownership) return;
            await manager.delete(EntityOwnershipUserEntity, {
                ownershipId: ownership.id,
            });
            await manager.delete(EntityOwnershipEntity, { id: ownership.id });
        });
    }

    private select(
        q: OwnershipQuery,
    ): SelectQueryBuilder<EntityOwnershipEntity> {
        const qb = this.repository.createQueryBuilder('o');
        const equal = (column: string, value: unknown) =>
            qb.andWhere(`o.${column} = :${column}`, {
                [column]: String(value),
            });

        if (q.entityGroup) equal('entityGroup', q.entityGroup);
        if (q.entityName) equal('entityName', q.entityName);
        if (q.entityId) equal('entityId', q.entityId);
        else if (q.requireEntityId) qb.andWhere('o.entityId IS NOT NULL');
        if (q.entityOwnershipGroupId)
            equal('entityOwnershipGroupId', q.entityOwnershipGroupId);

        if (q.access) {
            const { userId, requestedCapabilities, viaGroupIds } = q.access;
            // A union instead of OR, so that both sides can use their index.
            let ids = `SELECT u.ownershipId AS id FROM ${USERS} u WHERE u.userId = :accessUser`;
            qb.setParameter('accessUser', String(userId));
            // No alternatives, or an empty one, means "any capability".
            if (
                requestedCapabilities?.length &&
                requestedCapabilities.every((c) => c?.length)
            ) {
                const alternatives = requestedCapabilities.map((c, i) => {
                    qb.setParameter(`capabilities${i}`, JSON.stringify(c));
                    return `JSON_CONTAINS(u.capabilities, :capabilities${i})`;
                });
                ids += ` AND (${alternatives.join(' OR ')})`;
            }
            if (viaGroupIds.length) {
                ids += ` UNION SELECT g.id AS id FROM ${OWNERSHIPS} g WHERE g.entityOwnershipGroupId IN (:...viaGroupIds)`;
                qb.setParameter('viaGroupIds', viaGroupIds.map(String));
            } else {
                ids = ids.replace('SELECT', 'SELECT DISTINCT');
            }
            qb.innerJoin(`(${ids})`, 'access', 'access.id = o.id');
        }
        return qb;
    }

    private async lock(
        manager: EntityManager,
        where: FindOptionsWhere<EntityOwnershipEntity>,
    ) {
        return manager.findOne(EntityOwnershipEntity, {
            select: { id: true },
            where,
            lock: { mode: 'pessimistic_write' },
        });
    }

    private async insertUsers(
        manager: EntityManager,
        ownershipId: string,
        users: IUserCapability[],
    ) {
        if (!users.length) return;
        await manager.insert(
            EntityOwnershipUserEntity,
            users.map((u) => ({
                ownershipId,
                userId: u.userId,
                capabilities: u.capabilities ?? [],
            })),
        );
    }

    private async withUsers(
        found: EntityOwnershipEntity[],
    ): Promise<EntityOwnershipEntity[]> {
        if (!found.length) return found;
        const rows = await this.repository.manager.find(
            EntityOwnershipUserEntity,
            {
                where: { ownershipId: In(found.map((o) => o.id)) },
                order: { id: 'ASC' },
            },
        );
        const users = new Map<string, IUserCapability[]>();
        for (const row of rows) {
            const list = users.get(row.ownershipId) ?? [];
            list.push({
                userId: row.userId ?? undefined,
                capabilities: row.capabilities,
            });
            users.set(row.ownershipId, list);
        }
        return found.map((o) =>
            this.remember(this.track(o), users.get(o.id) ?? []),
        );
    }

    private remember(model: EntityOwnershipEntity, users: IUserCapability[]) {
        model.userCapabilities = users;
        this.loadedUsers.set(model, JSON.stringify(plainUsers(users)));
        return model;
    }
}
