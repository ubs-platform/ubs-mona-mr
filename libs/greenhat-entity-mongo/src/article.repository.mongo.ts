import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import type {
    GreenhatId,
    IDocArticleModel,
    IDocArticleRepository,
} from '@ubs-platform/greenhat-repository';
import { DocArticle, DocArticleDoc } from './entities';

type Id = GreenhatId | string;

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
        const filter: FilterQuery<DocArticle> = { _id: id, deactivated: false };
        if (projectId !== undefined) {
            filter.projectId = projectId;
        }
        return this.model.findOne(filter).exec();
    }

    async findActiveByNameLower(
        projectId: Id,
        nameLower: string,
        excludeId?: Id,
    ) {
        const filter: FilterQuery<DocArticle> = {
            projectId,
            nameLower,
            deactivated: false,
        };
        if (excludeId !== undefined) {
            filter._id = { $ne: excludeId };
        }
        return this.model.findOne(filter).exec();
    }

    async listChildren(projectId: Id, parentId: Id | null) {
        return this.model
            .find({ projectId, deactivated: false, parentId })
            .sort({ name: 1, _id: 1 })
            .exec();
    }

    async countActiveChildren(projectId: Id, rootId: Id) {
        return this.model
            .countDocuments({ projectId, deactivated: false, parentId: rootId })
            .exec();
    }

    async countActiveDescendants(projectId: Id, rootId: Id) {
        return this.model
            .countDocuments({
                projectId,
                deactivated: false,
                ancestors: rootId,
            })
            .exec();
    }

    async deactivateSubtree(projectId: Id, rootId: Id, updatedBy: string) {
        const res = await this.model
            .updateMany(
                {
                    projectId,
                    deactivated: false,
                    $or: [{ _id: rootId }, { ancestors: rootId }],
                },
                { $set: { deactivated: true, updatedBy } },
            )
            .exec();
        return res.modifiedCount || 0;
    }

    async save(model: IDocArticleModel) {
        return (model as unknown as DocArticleDoc).save();
    }
}
