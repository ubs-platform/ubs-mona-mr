import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    isDuplicateKeyError,
    isUuid,
    likeContains,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import {
    UniqueConstraintError,
    type GroupSearchCriteria,
    type GroupSort,
    type IEntityOwnershipGroupInvitationModel,
    type IEntityOwnershipGroupInvitationRepository,
    type IEntityOwnershipGroupModel,
    type IEntityOwnershipGroupRepository,
    type IGroupEntityCapability,
    type IGroupUserCapability,
} from '@ubs-platform/users-repository';
import { EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import {
    EntityOwnershipGroupEntity,
    EntityOwnershipGroupInvitationEntity,
    EntityOwnershipGroupMemberEntity,
} from './ownership.entities';

/** No alternatives, or an empty one, means "any capability". */
function satisfies(held: number[], requested?: number[][]): boolean {
    if (!requested?.length || requested.some((c) => !c?.length)) return true;
    return requested.some((all) => all.every((c) => held.includes(c)));
}

function plainEntityCapabilities(
    list?: IGroupEntityCapability[],
): IGroupEntityCapability[] {
    return (list ?? []).map((c) => ({
        entityGroup: c.entityGroup,
        entityName: c.entityName,
        capabilities: [...(c.capabilities ?? [])],
    }));
}

function plainMembers(
    members?: IGroupUserCapability[],
): IGroupUserCapability[] {
    return (members ?? []).map((m) => ({
        userId: m.userId,
        userFullName: m.userFullName,
        groupCapabilities: [...(m.groupCapabilities ?? [])],
        entityCapabilities: plainEntityCapabilities(m.entityCapabilities),
    }));
}

@Injectable()
export class SqlEntityOwnershipGroupRepository
    extends TypeormRepositoryWrap<EntityOwnershipGroupEntity>
    implements IEntityOwnershipGroupRepository
{
    /** The members of each model as they were loaded, to notice changes. */
    private readonly loadedMembers = new WeakMap<
        EntityOwnershipGroupEntity,
        string[]
    >();

    constructor(
        @InjectRepository(EntityOwnershipGroupEntity)
        repository: Repository<EntityOwnershipGroupEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'ASC' } });
    }

    async findById(id: any): Promise<EntityOwnershipGroupEntity | null> {
        if (!isUuid(id)) throw new Error('Invalid group id');
        return this.findByIdOrNull(id);
    }

    async findByIdOrNull(id: any): Promise<EntityOwnershipGroupEntity | null> {
        return isUuid(id) ? this.first({ id }) : null;
    }

    async findByCreationKey(
        key: string,
    ): Promise<EntityOwnershipGroupEntity | null> {
        return this.first({ creationKey: exactly(key) });
    }

    async findIdsWithMemberEntityCapability(q: {
        userId: string;
        groupId?: string;
        entityGroup?: string;
        entityName?: string;
        requestedCapabilities?: number[][];
    }): Promise<string[]> {
        if (q.groupId && !isUuid(q.groupId)) return [];
        // A user is in few groups, so the capabilities are compared here.
        const memberships = await this.repository.manager.findBy(
            EntityOwnershipGroupMemberEntity,
            {
                userId: exactly(q.userId),
                ...(q.groupId ? { groupId: exactly(q.groupId) } : {}),
            },
        );
        const ids = memberships
            .filter((m) =>
                m.entityCapabilities.some(
                    (c) =>
                        (!q.entityGroup || c.entityGroup === q.entityGroup) &&
                        (!q.entityName || c.entityName === q.entityName) &&
                        satisfies(c.capabilities, q.requestedCapabilities),
                ),
            )
            .map((m) => m.groupId);
        return [...new Set(ids)];
    }

    async findByAnyMember(
        userIds: string[],
    ): Promise<EntityOwnershipGroupEntity[]> {
        return this.find({ id: In(await this.groupIdsOf(userIds)) });
    }

    async findByMember(
        userId: string,
        requestedCapabilities?: number[][],
    ): Promise<EntityOwnershipGroupEntity[]> {
        const groups = await this.findByAnyMember([userId]);
        if (!requestedCapabilities?.length) return groups;
        return groups.filter((group) =>
            requestedCapabilities.some(
                (all) =>
                    all?.length &&
                    group.userCapabilities.some(
                        (m) =>
                            m.userId === userId &&
                            all.every((c) => m.groupCapabilities.includes(c)),
                    ),
            ),
        );
    }

    async search(
        criteria: GroupSearchCriteria,
        sort?: GroupSort,
    ): Promise<EntityOwnershipGroupEntity[]> {
        const found = await this.repository.find({
            where: await this.where(criteria),
            order: this.order(this.sortOf(sort)),
        });
        return this.withMembers(found);
    }

    async searchPage(
        criteria: GroupSearchCriteria,
        page: number | string,
        size: number | string,
        sort?: GroupSort,
    ) {
        const result = await this.modelSearch(
            size,
            page,
            this.sortOf(sort),
            await this.where(criteria),
        );
        await this.withMembers(result.content);
        return result;
    }

    async find(params: any): Promise<EntityOwnershipGroupEntity[]> {
        return this.withMembers(await super.find(params));
    }

    /** String capabilities were never stored in SQL. */
    async findWithLegacyCapabilities(): Promise<EntityOwnershipGroupEntity[]> {
        return [];
    }

    newModel(
        fields: Partial<IEntityOwnershipGroupModel>,
    ): EntityOwnershipGroupEntity {
        const model = this.repository.create({
            creationKey: fields.creationKey,
            creationFingerprint: fields.creationFingerprint,
            name: fields.name,
            description: fields.description,
            overriderRoles: [...(fields.overriderRoles ?? [])],
            membersVersion: 0,
        });
        model.userCapabilities = plainMembers(fields.userCapabilities);
        return model;
    }

    async save(
        model: IEntityOwnershipGroupModel,
    ): Promise<EntityOwnershipGroupEntity> {
        const group = model as EntityOwnershipGroupEntity;
        const members = plainMembers(group.userCapabilities);
        const loaded = this.loadedMembers.get(group) ?? [];
        const current = members.map((m) => JSON.stringify(m));
        const unchanged = loaded.every((m, i) => m === current[i]);

        if (!unchanged || members.length < loaded.length) {
            // Only additions can be combined with those of others.
            if (!(await this.saveMembersIfUnchanged(group))) {
                throw new Error('The group members were changed concurrently');
            }
            return this.saveModel(group);
        }

        const added = members.slice(loaded.length);
        try {
            await this.repository.manager.transaction(async (manager) => {
                await this.saveModel(group, manager);
                if (added.length) await this.addMembers(manager, group, added);
            });
        } catch (error: unknown) {
            if (isDuplicateKeyError(error)) {
                throw new UniqueConstraintError(
                    'Group creation key already used',
                    error,
                );
            }
            throw error;
        }
        if (added.length) await this.withMembers([group]);
        return group;
    }

    async saveMembersIfUnchanged(
        model: IEntityOwnershipGroupModel,
    ): Promise<boolean> {
        const group = model as EntityOwnershipGroupEntity;
        const members = plainMembers(group.userCapabilities);
        const saved = await this.repository.manager.transaction(
            async (manager) => {
                // Locks the group; matches nothing if somebody was faster.
                const { affected } = await manager.increment(
                    EntityOwnershipGroupEntity,
                    {
                        id: exactly(group.id),
                        membersVersion: group.membersVersion,
                    },
                    'membersVersion',
                    1,
                );
                if (!affected) return false;
                await manager.delete(EntityOwnershipGroupMemberEntity, {
                    groupId: group.id,
                });
                await this.insertMembers(manager, group.id, members);
                return true;
            },
        );
        if (saved) {
            this.setVersion(group, group.membersVersion + 1);
            this.remember(group, members);
        }
        return saved;
    }

    async deleteById(id: any): Promise<void> {
        if (!isUuid(id)) return;
        await this.repository.manager.transaction(async (manager) => {
            // First the group: it is the lock for its members.
            await manager.delete(EntityOwnershipGroupEntity, { id });
            await manager.delete(EntityOwnershipGroupMemberEntity, {
                groupId: id,
            });
        });
    }

    /** The unique index belongs to the table. */
    async ensureIndexes(): Promise<void> {}

    private async addMembers(
        manager: EntityManager,
        group: EntityOwnershipGroupEntity,
        added: IGroupUserCapability[],
    ) {
        const { affected } = await manager.increment(
            EntityOwnershipGroupEntity,
            { id: group.id },
            'membersVersion',
            1,
        );
        if (!affected) throw new Error('The record no longer exists');
        // Somebody may have added the same user since the group was loaded.
        // The locking read sees rows committed after this transaction began.
        const existing = await manager.find(EntityOwnershipGroupMemberEntity, {
            where: { groupId: group.id },
            lock: { mode: 'pessimistic_write' },
        });
        const stored = await manager.findOneOrFail(EntityOwnershipGroupEntity, {
            select: { id: true, membersVersion: true },
            where: { id: group.id },
            lock: { mode: 'pessimistic_write' },
        });
        this.setVersion(group, stored.membersVersion);
        const known = new Set(existing.map((m) => m.userId));
        await this.insertMembers(
            manager,
            group.id,
            added.filter((m) => !known.has(m.userId)),
        );
    }

    private async insertMembers(
        manager: EntityManager,
        groupId: string,
        members: IGroupUserCapability[],
    ) {
        if (!members.length) return;
        await manager.insert(
            EntityOwnershipGroupMemberEntity,
            members.map((m) => ({
                groupId,
                userId: m.userId,
                userFullName: m.userFullName,
                groupCapabilities: m.groupCapabilities,
                entityCapabilities: m.entityCapabilities,
            })),
        );
    }

    private async first(
        where: FindOptionsWhere<EntityOwnershipGroupEntity>,
    ): Promise<EntityOwnershipGroupEntity | null> {
        const [found] = await this.find(where);
        return found ?? null;
    }

    private async groupIdsOf(userIds: string[]): Promise<string[]> {
        const memberships = await this.repository.manager.find(
            EntityOwnershipGroupMemberEntity,
            {
                select: { id: true, groupId: true },
                where: { userId: In((userIds ?? []).map(String)) },
            },
        );
        return [...new Set(memberships.map((m) => m.groupId))];
    }

    private async where(
        c: GroupSearchCriteria,
    ): Promise<FindOptionsWhere<EntityOwnershipGroupEntity>> {
        return {
            ...(c.nameContains ? { name: likeContains(c.nameContains) } : {}),
            ...(c.descriptionContains
                ? { description: likeContains(c.descriptionContains) }
                : {}),
            ...(c.memberUserId
                ? { id: In(await this.groupIdsOf([c.memberUserId])) }
                : {}),
        };
    }

    private sortOf(sort?: GroupSort) {
        return sort ? { [sort.field]: sort.direction } : {};
    }

    /**
     * Reads the version before the members. If the members change in between,
     * the version is too old and the next conditional save is refused.
     */
    private async withMembers(
        groups: EntityOwnershipGroupEntity[],
    ): Promise<EntityOwnershipGroupEntity[]> {
        if (!groups.length) return groups;
        const rows = await this.repository.manager.find(
            EntityOwnershipGroupMemberEntity,
            {
                where: { groupId: In(groups.map((g) => g.id)) },
                order: { id: 'ASC' },
            },
        );
        for (const group of groups) {
            this.track(group);
            this.remember(
                group,
                rows
                    .filter((row) => row.groupId === group.id)
                    .map((row) => ({
                        userId: row.userId ?? undefined,
                        userFullName: row.userFullName ?? undefined,
                        groupCapabilities: row.groupCapabilities,
                        entityCapabilities: row.entityCapabilities,
                    })),
            );
        }
        return groups;
    }

    private setVersion(group: EntityOwnershipGroupEntity, version: number) {
        group.membersVersion = version;
        // Otherwise the next save could write an old version back.
        this.trackColumn(group, 'membersVersion');
    }

    private remember(
        group: EntityOwnershipGroupEntity,
        members: IGroupUserCapability[],
    ) {
        group.userCapabilities = members;
        this.loadedMembers.set(
            group,
            plainMembers(members).map((m) => JSON.stringify(m)),
        );
    }
}

@Injectable()
export class SqlEntityOwnershipGroupInvitationRepository
    extends TypeormRepositoryWrap<EntityOwnershipGroupInvitationEntity>
    implements IEntityOwnershipGroupInvitationRepository
{
    constructor(
        @InjectRepository(EntityOwnershipGroupInvitationEntity)
        repository: Repository<EntityOwnershipGroupInvitationEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'ASC' } });
    }

    async findById(
        id: any,
    ): Promise<EntityOwnershipGroupInvitationEntity | null> {
        return isUuid(id) ? super.findById(id) : null;
    }

    async findForGroupAndInvitedUser(
        entityOwnershipGroupId: string,
        invitedUserId: string,
    ): Promise<EntityOwnershipGroupInvitationEntity | null> {
        return this.findOne({
            entityOwnershipGroupId: exactly(entityOwnershipGroupId),
            invitedUserId: exactly(invitedUserId),
        });
    }

    async listForInvitedUser(
        userId: string,
    ): Promise<EntityOwnershipGroupInvitationEntity[]> {
        return this.find({ invitedUserId: exactly(userId) });
    }

    async listForGroup(
        entityOwnershipGroupId: string,
    ): Promise<EntityOwnershipGroupInvitationEntity[]> {
        return this.find({
            entityOwnershipGroupId: exactly(entityOwnershipGroupId),
        });
    }

    /** String capabilities were never stored in SQL. */
    async findWithLegacyCapabilities(): Promise<
        EntityOwnershipGroupInvitationEntity[]
    > {
        return [];
    }

    newModel(
        fields: Partial<IEntityOwnershipGroupInvitationModel>,
    ): EntityOwnershipGroupInvitationEntity {
        return this.repository.create({
            invitedUserName: fields.invitedUserName,
            invitedUserId: fields.invitedUserId,
            invitedByUserId: fields.invitedByUserId,
            invitedByUserName: fields.invitedByUserName,
            entityOwnershipGroupId: fields.entityOwnershipGroupId,
            groupCapabilities: [...(fields.groupCapabilities ?? [])],
            entityCapabilities: plainEntityCapabilities(
                fields.entityCapabilities,
            ),
            eogName: fields.eogName,
            eogDescription: fields.eogDescription,
            eogId: fields.eogId,
            createdAt: fields.createdAt ?? new Date(),
        });
    }

    async save(
        model: IEntityOwnershipGroupInvitationModel,
    ): Promise<EntityOwnershipGroupInvitationEntity> {
        return this.saveModel(model as EntityOwnershipGroupInvitationEntity);
    }

    async deleteById(id: any): Promise<void> {
        if (isUuid(id)) await super.deleteById(id);
    }

    async deleteForInvitedUser(id: any, userId: string): Promise<void> {
        if (!isUuid(id)) return;
        await this.repository.delete({ id, invitedUserId: exactly(userId) });
    }
}
