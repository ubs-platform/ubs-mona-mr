import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, HydratedDocument, isValidObjectId, Model } from 'mongoose';
import { MongooseSearchUtil } from '@ubs-platform/crud-base';
import {
    UniqueConstraintError,
    type GroupSearchCriteria,
    type GroupSort,
    type IEntityOwnershipGroupInvitationModel,
    type IEntityOwnershipGroupInvitationRepository,
    type IEntityOwnershipGroupModel,
    type IEntityOwnershipGroupRepository,
} from '@ubs-platform/users-repository';
import { EntityOwnershipGroup } from './entity-ownership-group.schema';
import { EntityOwnershipGroupInvitation } from './entity-ownership-group-invitation.schema';
import { capabilityFilter } from './entity-ownership.repository.mongo';

/** Matches `text` literally: user input must never become a regular expression. */
function containsIgnoreCase(text: string) {
    return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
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
export class MongoEntityOwnershipGroupRepository implements IEntityOwnershipGroupRepository {
    constructor(
        @InjectModel(EntityOwnershipGroup.name)
        private readonly model: Model<EntityOwnershipGroup>,
    ) {}

    async findById(id: any) {
        return this.model.findById(id).exec();
    }

    async findByIdOrNull(id: any) {
        if (!id || !isValidObjectId(id)) return null;
        return this.model.findById(id).exec();
    }

    async findByCreationKey(key: string) {
        return this.model.findOne({ creationKey: key }).exec();
    }

    async findIdsWithMemberEntityCapability(q: {
        userId: string;
        groupId?: string;
        entityGroup?: string;
        entityName?: string;
        requestedCapabilities?: number[][];
    }) {
        if (q.groupId && !isValidObjectId(q.groupId)) return [];
        const groups = await this.model
            .find(
                {
                    ...(q.groupId ? { _id: q.groupId } : {}),
                    userCapabilities: {
                        $elemMatch: {
                            userId: q.userId,
                            entityCapabilities: {
                                $elemMatch: {
                                    ...(q.entityGroup ? { entityGroup: q.entityGroup } : {}),
                                    ...(q.entityName ? { entityName: q.entityName } : {}),
                                    ...capabilityFilter(q.requestedCapabilities),
                                },
                            },
                        },
                    },
                },
                { _id: 1 },
            )
            .lean()
            .exec();
        return groups.map((g) => String(g._id));
    }

    async findByAnyMember(userIds: string[]) {
        return this.model.find({ 'userCapabilities.userId': { $in: userIds } }).exec();
    }

    async findByMember(userId: string, requestedCapabilities?: number[][]) {
        if (!requestedCapabilities?.length) {
            return this.model.find({ 'userCapabilities.userId': userId }).exec();
        }
        return this.model
            .find({
                userCapabilities: {
                    $elemMatch: {
                        userId,
                        $or: requestedCapabilities.map((c) => ({
                            groupCapabilities: { $all: c },
                        })),
                    },
                },
            })
            .exec();
    }

    /** The Mongo filter for a group search. Public for tests. */
    searchFilter(c: GroupSearchCriteria): QueryFilter<EntityOwnershipGroup> {
        const s: QueryFilter<EntityOwnershipGroup> = {};
        if (c.descriptionContains) {
            s.description = { $regex: containsIgnoreCase(c.descriptionContains) };
        }
        if (c.nameContains) {
            s.name = { $regex: containsIgnoreCase(c.nameContains) };
        }
        if (c.memberUserId) {
            s['userCapabilities.userId'] = c.memberUserId;
        }
        return s;
    }

    /** Numeric directions: the paged search uses an aggregate `$sort`, which rejects 'asc'/'desc'. */
    private sortOf(sort?: GroupSort): Record<string, 1 | -1> | undefined {
        return sort ? { [sort.field]: sort.direction === 'desc' ? -1 : 1 } : undefined;
    }

    async search(criteria: GroupSearchCriteria, sort?: GroupSort) {
        return this.model.find(this.searchFilter(criteria)).sort(this.sortOf(sort)).exec();
    }

    async searchPage(
        criteria: GroupSearchCriteria,
        page: number | string,
        size: number | string,
        sort?: GroupSort,
    ) {
        return MongooseSearchUtil.modelSearch<IEntityOwnershipGroupModel>(
            this.model,
            size,
            page,
            this.sortOf(sort) ?? {},
            { $match: this.searchFilter(criteria) },
        );
    }

    async findWithLegacyCapabilities() {
        return this.model
            .find({
                $or: [
                    { 'userCapabilities.groupCapability': { $exists: true } },
                    { 'userCapabilities.entityCapabilities.capability': { $exists: true } },
                ],
            })
            .exec();
    }

    newModel(fields: Partial<IEntityOwnershipGroupModel>) {
        return new this.model(fields);
    }

    async save(
        model: IEntityOwnershipGroupModel,
        options?: { capabilitiesMutated?: boolean },
    ) {
        const doc = model as HydratedDocument<EntityOwnershipGroup>;
        // Only when needed: marking the array modified also bumps __v, which
        // the optimistic member update checks.
        if (options?.capabilitiesMutated) doc.markModified('userCapabilities');
        try {
            return await doc.save();
        } catch (error: unknown) {
            if (isDuplicateKey(error)) {
                throw new UniqueConstraintError('Group creation key already used', error);
            }
            throw error;
        }
    }

    async saveMembersIfUnchanged(model: IEntityOwnershipGroupModel) {
        const doc = model as HydratedDocument<EntityOwnershipGroup>;
        const result = await this.model.updateOne(
            { _id: doc._id, __v: doc.__v },
            { $set: { userCapabilities: doc.userCapabilities }, $inc: { __v: 1 } },
        );
        return result.modifiedCount > 0;
    }

    async deleteById(id: any) {
        await this.model.findByIdAndDelete(id).exec();
    }

    async ensureIndexes() {
        await this.model.collection.createIndex(
            { creationKey: 1 },
            { unique: true, sparse: true },
        );
    }
}

@Injectable()
export class MongoEntityOwnershipGroupInvitationRepository
    implements IEntityOwnershipGroupInvitationRepository
{
    constructor(
        @InjectModel(EntityOwnershipGroupInvitation.name)
        private readonly model: Model<EntityOwnershipGroupInvitation>,
    ) {}

    async findById(id: any) {
        return this.model.findOne({ _id: id }).exec();
    }

    async findForGroupAndInvitedUser(entityOwnershipGroupId: string, invitedUserId: string) {
        return this.model.findOne({ entityOwnershipGroupId, invitedUserId }).exec();
    }

    async listForInvitedUser(userId: string) {
        return this.model.find({ invitedUserId: userId }).exec();
    }

    async listForGroup(entityOwnershipGroupId: string) {
        return this.model.find({ entityOwnershipGroupId }).exec();
    }

    async findWithLegacyCapabilities() {
        return this.model
            .find({
                $or: [
                    { groupCapability: { $exists: true } },
                    { 'entityCapabilities.capability': { $exists: true } },
                ],
            })
            .exec();
    }

    newModel(fields: Partial<IEntityOwnershipGroupInvitationModel>) {
        return new this.model(fields);
    }

    async save(model: IEntityOwnershipGroupInvitationModel) {
        return (model as HydratedDocument<EntityOwnershipGroupInvitation>).save();
    }

    async deleteById(id: any) {
        await this.model.findByIdAndDelete(id).exec();
    }

    async deleteForInvitedUser(id: any, userId: string) {
        await this.model.findOneAndDelete({ _id: id, invitedUserId: userId }).exec();
    }
}
