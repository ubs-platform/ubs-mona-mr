import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { TypeormRepositoryWrap } from '@ubs-platform/crud-base-typeorm';
import type {
    IEntityPropertyModel,
    IEntityPropertyRepository,
} from '@ubs-platform/files-repository';
import { Repository } from 'typeorm';
import { EntityPropertyEntity } from './entity-property.entity';

@Injectable()
export class SqlEntityPropertyRepository
    extends TypeormRepositoryWrap<EntityPropertyEntity>
    implements IEntityPropertyRepository
{
    constructor(
        @InjectRepository(EntityPropertyEntity)
        repository: Repository<EntityPropertyEntity>,
    ) {
        super(repository);
    }

    async findByCategory(
        category: string,
    ): Promise<EntityPropertyEntity | null> {
        return this.findOne({ category: String(category) });
    }

    newModel(): EntityPropertyEntity {
        return this.repository.create();
    }

    async save(model: IEntityPropertyModel): Promise<EntityPropertyEntity> {
        return this.saveModel(model as EntityPropertyEntity);
    }
}
