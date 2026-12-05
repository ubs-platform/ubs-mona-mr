import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, HydratedDocument, Model } from 'mongoose';
import type {
    IEntityOwnershipModel,
    IEntityOwnershipRepository,
    OwnershipIdentity,
    OwnershipQuery,
} from '@ubs-platform/users-repository';
import { EntityOwnership } from './entity-ownership.schema';

/**
 * An inner list that is empty means "any capability" (the same meaning as
 * hasCapabilityFromInnerArray). `$all: []` matches nothing in Mongo, so no
 * filter is applied in that case.
 */
export function capabilityFilter(requested?: number[][]): Record<string, unknown> {
    if (!requested?.length || requested.some((c) => !c?.length)) return {};
    return { $or: requested.map((cap) => ({ capabilities: { $all: cap } })) };
}

function isDuplicateKey(error: unknown) {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
    );
}

@Injectable()
export class MongoEntityOwnershipRepository implements IEntityOwnershipRepository {
    constructor(
        @InjectModel(EntityOwnership.name)
        private readonly model: Model<EntityOwnership>,
    ) {}

    /** The Mongo filter for an ownership query. Public for tests. */
    buildFilter(q: OwnershipQuery): FilterQuery<EntityOwnership> {
        const filter: FilterQuery<EntityOwnership> = {};
        if (q.entityGroup) filter.entityGroup = q.entityGroup;
        if (q.entityName) filter.entityName = q.entityName;
        if (q.entityId) filter.entityId = String(q.entityId);
        else if (q.requireEntityId) filter.entityId = { $ne: null };
        if (q.entityOwnershipGroupId) filter.entityOwnershipGroupId = q.entityOwnershipGroupId;

        if (q.access) {
            const { userId, requestedCapabilities, viaGroupIds } = q.access;
            filter.$or = [
                {
                    userCapabilities: {
                        $elemMatch: { userId, ...capabilityFilter(requestedCapabilities) },
                    },
                },
                ...(viaGroupIds.length
                    ? [{ entityOwnershipGroupId: { $in: viaGroupIds } }]
                    : []),
            ];
        }
        return filter;
    }

    private identityFilter(i: OwnershipIdentity) {
        return { entityGroup: i.entityGroup, entityName: i.entityName, entityId: i.entityId };
    }

    async findMany(query: OwnershipQuery) {
        return this.model.find(this.buildFilter(query)).exec();
    }

    async findEntityIds(query: OwnershipQuery) {
        const found = await this.model
            .find(this.buildFilter(query), { entityId: 1 })
            .lean()
            .exec();
        return found.map((a) => String(a.entityId));
    }

    async findEntityIdsPage(query: OwnershipQuery, page: number, size: number) {
        const filter = this.buildFilter(query);
        const [found, total] = await Promise.all([
            this.model
                .find(filter, { entityId: 1 })
                .sort({ _id: -1 })
                .skip(page * size)
                .limit(size)
                .lean()
                .exec(),
            this.model.countDocuments(filter).exec(),
        ]);
        return { ids: found.map((a) => String(a.entityId)), total };
    }

    async findOneByIdentity(identity: OwnershipIdentity) {
        return this.model.findOne(this.identityFilter(identity)).exec();
    }

    async existsForGroup(entityOwnershipGroupId: string) {
        return !!(await this.model.exists({ entityOwnershipGroupId }));
    }

    async findWithLegacyCapabilities() {
        return this.model
            .find({ 'userCapabilities.capability': { $exists: true } })
            .exec();
    }

    newModel(fields: Partial<IEntityOwnershipModel>) {
        return new this.model(fields);
    }

    async save(model: IEntityOwnershipModel) {
        const doc = model as HydratedDocument<EntityOwnership>;
        // Capabilities may have been changed in place (for example by the migration).
        doc.markModified('userCapabilities');
        return doc.save();
    }

    async insertIfMissing(
        identity: Required<OwnershipIdentity>,
        fields: Partial<IEntityOwnershipModel>,
    ) {
        const filter = this.identityFilter(identity);
        try {
            await this.model.updateOne(
                filter,
                { $setOnInsert: { ...filter, ...fields } },
                { upsert: true },
            );
        } catch (error: unknown) {
            // A concurrent upsert of the same identity hit the unique index.
            if (!isDuplicateKey(error)) throw error;
        }
    }

    async setUserCapabilities(
        identity: OwnershipIdentity,
        userId: string,
        capabilities: number[],
    ) {
        const filter = this.identityFilter(identity);
        const updated = await this.model.updateOne(
            { ...filter, 'userCapabilities.userId': userId },
            { $set: { 'userCapabilities.$[related].capabilities': capabilities } },
            { arrayFilters: [{ 'related.userId': userId }] },
        );
        if (updated.matchedCount > 0) return true;

        const pushed = await this.model.updateOne(
            { ...filter, 'userCapabilities.userId': { $ne: userId } },
            { $push: { userCapabilities: { userId, capabilities } } },
        );
        return pushed.matchedCount > 0;
    }

    async removeUser(identity: OwnershipIdentity, userId: string) {
        await this.model.updateOne(this.identityFilter(identity), {
            $pull: { userCapabilities: { userId } },
        });
    }

    async removeUserFromGroupOwnerships(entityOwnershipGroupId: string, userId: string) {
        await this.model
            .updateMany(
                { entityOwnershipGroupId, userCapabilities: { $elemMatch: { userId } } },
                { $pull: { userCapabilities: { userId } } },
            )
            .exec();
    }

    async deleteByIdentity(identity: OwnershipIdentity) {
        await this.model.deleteOne(this.identityFilter(identity));
    }
}
