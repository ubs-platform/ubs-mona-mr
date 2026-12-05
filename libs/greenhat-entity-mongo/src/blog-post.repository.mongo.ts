import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, isValidObjectId, Model } from 'mongoose';
import { UniqueConstraintError } from '@ubs-platform/greenhat-repository';
import type {
    GreenhatPage,
    IDocBlogPostModel,
    IDocBlogPostRepository,
} from '@ubs-platform/greenhat-repository';
import { DocBlogPost, DocBlogPostDoc } from './entities';

const MONGO_DUPLICATE_KEY = 11000;

@Injectable()
export class MongoDocBlogPostRepository implements IDocBlogPostRepository {
    constructor(
        @InjectModel(DocBlogPost.name)
        private readonly model: Model<DocBlogPost>,
    ) {}

    newModel(): DocBlogPostDoc {
        return new this.model();
    }

    async findActiveById(id: string) {
        if (!isValidObjectId(id)) {
            return null;
        }
        return this.model.findOne({ _id: id, deactivated: false }).exec();
    }

    async findActiveBySlug(slug: string, excludeId?: string) {
        const filter: FilterQuery<DocBlogPost> = { slug, deactivated: false };
        if (excludeId) {
            filter._id = { $ne: excludeId };
        }
        return this.model.findOne(filter).exec();
    }

    async findPublishedBySlug(slug: string) {
        return this.model
            .findOne({ slug, status: 'published', deactivated: false })
            .exec();
    }

    async listActive(
        status: IDocBlogPostModel['status'] | undefined,
        page: number,
        size: number,
    ) {
        const filter: FilterQuery<DocBlogPost> = { deactivated: false };
        if (status) {
            filter.status = status;
        }
        return this.page(filter, { updatedAt: -1 }, page, size);
    }

    async listPublished(page: number, size: number) {
        return this.page(
            { status: 'published', deactivated: false },
            { publishedAt: -1 },
            page,
            size,
        );
    }

    async save(model: IDocBlogPostModel) {
        try {
            return await (model as unknown as DocBlogPostDoc).save();
        } catch (e: any) {
            if (e?.code === MONGO_DUPLICATE_KEY) {
                throw new UniqueConstraintError('Blog slug must be unique', e);
            }
            throw e;
        }
    }

    private async page(
        filter: FilterQuery<DocBlogPost>,
        sort: Record<string, 1 | -1>,
        page: number,
        size: number,
    ): Promise<GreenhatPage<DocBlogPostDoc>> {
        const [items, total] = await Promise.all([
            this.model
                .find(filter)
                .sort(sort)
                .skip(page * size)
                .limit(size)
                .exec(),
            this.model.countDocuments(filter).exec(),
        ]);
        return { items, total };
    }
}
