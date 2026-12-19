import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type {
    ICommentFilterPatternFields,
    ICommentFilterPatternModel,
    ICommentFilterPatternRepository,
} from '@ubs-platform/social-repository';
import { CommentFilterPattern } from './comment-filter-pattern';

@Injectable()
export class MongoCommentFilterPatternRepository implements ICommentFilterPatternRepository {
    constructor(
        @InjectModel(CommentFilterPattern.name)
        private readonly model: Model<CommentFilterPattern>,
    ) {}

    async findEnabled() {
        return (await this.model.find({ enabled: true }).lean()).map(toModel);
    }

    async findAll() {
        return (await this.model.find().sort({ _id: 1 }).lean()).map(toModel);
    }

    async create(fields: ICommentFilterPatternFields) {
        const doc = await new this.model(fields).save();
        return toModel(doc.toObject());
    }

    async update(id: string, fields: ICommentFilterPatternFields) {
        const doc = await this.model.findByIdAndUpdate(id, fields, {
            returnDocument: 'after',
        });
        return doc ? toModel(doc.toObject()) : null;
    }

    async deleteById(id: string) {
        await this.model.findByIdAndDelete(id);
    }

    /**
     * No transaction: new patterns are inserted with a batch marker first;
     * only after that succeeds are the old ones deleted and the marker cleared.
     * A failed insert removes just the new batch.
     */
    async replaceAll(items: ICommentFilterPatternFields[]) {
        const importBatchId = new Types.ObjectId().toString();
        try {
            await this.model.insertMany(
                items.map((a) => ({ ...a, importBatchId })),
            );
        } catch (e) {
            await this.model.deleteMany({ importBatchId });
            throw e;
        }
        const removed = await this.model.deleteMany({
            importBatchId: { $ne: importBatchId },
        });
        await this.model.updateMany(
            { importBatchId },
            { $unset: { importBatchId: 1 } },
        );
        return removed.deletedCount ?? 0;
    }
}

function toModel(
    a:
        | CommentFilterPattern
        | (Omit<CommentFilterPattern, '_id'> & { _id: unknown }),
): ICommentFilterPatternModel {
    return { ...a, _id: String(a._id) } as ICommentFilterPatternModel;
}
