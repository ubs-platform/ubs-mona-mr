import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type {
    IGlobalVariableModel,
    IGlobalVariableRepository,
} from '@ubs-platform/notify-repository';
import { GlobalVariable } from './global-variable.model';

@Injectable()
export class MongoGlobalVariableRepository implements IGlobalVariableRepository {
    constructor(
        @InjectModel(GlobalVariable.name)
        private readonly model: Model<GlobalVariable>,
    ) {}

    async findAll(): Promise<GlobalVariable[]> {
        return this.model.find().exec();
    }

    async findById(id: string): Promise<GlobalVariable | null> {
        return this.model.findById(id).exec();
    }

    async findByName(name: string): Promise<GlobalVariable | null> {
        return this.model.findOne({ name }).exec();
    }

    async create(
        name: string,
        values: IGlobalVariableModel['values'],
    ): Promise<GlobalVariable> {
        const created = new this.model();
        created.name = name;
        created.values = values;
        // `values` is stored as a language map; tell mongoose it changed.
        created.markModified('values');
        return created.save();
    }

    async rename(id: string, name: string): Promise<GlobalVariable | null> {
        const variable = await this.model.findById(id).exec();
        if (!variable) {
            return null;
        }
        variable.name = name;
        return variable.save();
    }

    async setValue(
        name: string,
        language: string,
        value: string | undefined,
    ): Promise<GlobalVariable> {
        const existing =
            (await this.model.findOne({ name }).exec()) ||
            new this.model({ name, values: {} });
        existing.values[language] = value;
        existing.markModified('values');
        return existing.save();
    }
}
