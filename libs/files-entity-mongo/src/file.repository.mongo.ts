import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type { IFileModel, IFileRepository } from '@ubs-platform/files-repository';
import { FileModel } from './file.schema';

@Injectable()
export class MongoFileRepository implements IFileRepository {
    constructor(@InjectModel(FileModel.name) private readonly model: Model<FileModel>) {}

    async findByCategoryAndName(category: string, name: string) {
        return this.model.findOne({ name, category }).exec();
    }

    newModel() {
        return new this.model();
    }

    async save(model: IFileModel) {
        return (model as HydratedDocument<FileModel>).save();
    }

    async deleteOneByName(name: string) {
        await this.model.findOneAndDelete({ name }).exec();
    }

    async deleteByCategoryAndName(category: string, name: string) {
        const result = await this.model.deleteOne({ category, name }).exec();
        return result.deletedCount > 0;
    }

    async deleteExpiredVolatile(now: Date) {
        const result = await this.model
            .deleteMany({ volatile: true, expireAt: { $lte: now } })
            .exec();
        return result.deletedCount;
    }
}
