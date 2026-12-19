import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, Types } from 'mongoose';
import type {
    GreenhatId,
    IDocArticleModel,
    IDocArticleRepository,
} from '@ubs-platform/greenhat-repository';
import { DocArticle, DocArticleDoc } from './entities';

type Id = GreenhatId | string;

// Passes the id through unchanged; only satisfies Mongoose 9's stricter filter types.
// Do not stringify: these schema paths are Mixed (see entities.ts), so Mongoose does not cast them.
const asQueryId = (id: Id) => id as Types.ObjectId;

@Injectable()
export class MongoDocArticleRepository implements IDocArticleRepository {
    constructor(
        @InjectModel(DocArticle.name)
        private readonly model: Model<DocArticle>,
    ) {}

    newModel(): DocArticleDoc {
        return new this.model();
    }

    async findActive(id: Id, projectId?: Id) {
        const filter: QueryFilter<DocArticle> = { _id: asQueryId(id), deactivated: false };
        if (projectId !== undefined) {
            filter.projectId = asQueryId(projectId);
        }
        return this.model.findOne(filter).exec();
    }

    async findActiveByNameLower(
        projectId: Id,
        nameLower: string,
        excludeId?: Id,
    ) {
        const filter: QueryFilter<DocArticle> = {
            projectId: asQueryId(projectId),
            nameLower,
            deactivated: false,
        };
        if (excludeId !== undefined) {
            filter._id = { $ne: asQueryId(excludeId) };
        }
        return this.model.findOne(filter).exec();
    }

    async listChildren(projectId: Id, parentId: Id | null) {
        const filter: QueryFilter<DocArticle> = {
            projectId: asQueryId(projectId),
            deactivated: false,
            parentId: parentId === null ? null : asQueryId(parentId),
        };
        return this.model
            .find(filter)
            .sort({ name: 1, _id: 1 })
            .exec();
    }

    async countActiveChildren(projectId: Id, rootId: Id) {
        const filter: QueryFilter<DocArticle> = {
            projectId: asQueryId(projectId),
            deactivated: false,
            parentId: asQueryId(rootId),
        };
        return this.model.countDocuments(filter).exec();
    }

    async countActiveDescendants(projectId: Id, rootId: Id) {
        const filter: QueryFilter<DocArticle> = {
            projectId: asQueryId(projectId),
            deactivated: false,
            ancestors: asQueryId(rootId),
        };
        return this.model.countDocuments(filter).exec();
    }

    async deactivateSubtree(projectId: Id, rootId: Id, updatedBy: string) {
        const filter: QueryFilter<DocArticle> = {
            projectId: asQueryId(projectId),
            deactivated: false,
            $or: [
                { _id: asQueryId(rootId) },
                { ancestors: asQueryId(rootId) },
            ],
        };
        const res = await this.model
            .updateMany(
                filter,
                { $set: { deactivated: true, updatedBy } },
            )
            .exec();
        return res.modifiedCount || 0;
    }

    async save(model: IDocArticleModel) {
        return (model as unknown as DocArticleDoc).save();
    }
}
