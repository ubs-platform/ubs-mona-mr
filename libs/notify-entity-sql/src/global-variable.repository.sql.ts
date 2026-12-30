import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    isDuplicateKeyError,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IGlobalVariableModel,
    IGlobalVariableRepository,
} from '@ubs-platform/notify-repository';
import { Repository } from 'typeorm';
import { GlobalVariableEntity } from './global-variable.entity';

@Injectable()
export class SqlGlobalVariableRepository
    extends TypeormRepositoryWrap<GlobalVariableEntity>
    implements IGlobalVariableRepository
{
    constructor(
        @InjectRepository(GlobalVariableEntity)
        repository: Repository<GlobalVariableEntity>,
    ) {
        super(repository, { defaultOrder: { name: 'ASC' } });
    }

    async findByName(name: string): Promise<GlobalVariableEntity | null> {
        if (name == null) return null;
        return this.findOne({ name: String(name) });
    }

    async create(
        name: string,
        values: IGlobalVariableModel['values'],
    ): Promise<GlobalVariableEntity> {
        return this.saveModel(this.repository.create({ name, values }));
    }

    async rename(
        id: string,
        name: string,
    ): Promise<GlobalVariableEntity | null> {
        const variable = await this.findById(id);
        if (!variable) return null;
        variable.name = name;
        try {
            return await this.saveModel(variable);
        } catch (error) {
            if (!isDuplicateKeyError(error)) throw error;
            throw new ConflictException('conflict.global-variable');
        }
    }

    /** The editor saves every language of a variable with parallel requests. */
    async setValue(
        name: string,
        language: string,
        value: string | undefined,
    ): Promise<GlobalVariableEntity> {
        if (!(await this.findByName(name))) {
            try {
                await this.create(name, {} as IGlobalVariableModel['values']);
            } catch (error) {
                // A parallel request has just created it.
                if (!isDuplicateKeyError(error)) throw error;
            }
        }
        return this.repository.manager.transaction(async (manager) => {
            const variable = await manager.findOneOrFail(GlobalVariableEntity, {
                where: { name },
                lock: { mode: 'pessimistic_write' },
            });
            variable.values = {
                ...variable.values,
                [language]: value,
            } as IGlobalVariableModel['values'];
            return manager.save(variable);
        });
    }
}
