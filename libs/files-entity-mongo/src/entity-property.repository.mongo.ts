import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type {
    IEntityPropertyModel,
    IEntityPropertyRepository,
} from '@ubs-platform/files-repository';
import { EntityProperty } from './entity-property.schema';

@Injectable()
export class MongoEntityPropertyRepository implements IEntityPropertyRepository {
    constructor(
        @InjectModel(EntityProperty.name)
        private readonly model: Model<EntityProperty>,
    ) {}

    async findByCategory(category: string) {
        return this.model.findOne({ category }).exec();
    }

    newModel() {
        return new this.model();
    }

    async save(model: IEntityPropertyModel) {
        return (model as HydratedDocument<EntityProperty>).save();
    }
}
