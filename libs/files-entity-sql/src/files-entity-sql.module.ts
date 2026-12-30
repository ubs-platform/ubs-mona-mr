import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
    ENTITY_PROPERTY_REPOSITORY,
    FILE_REPOSITORY,
} from '@ubs-platform/files-repository';
import { EntityPropertyEntity } from './entity-property.entity';
import { SqlEntityPropertyRepository } from './entity-property.repository.sql';
import {
    FileChunkEntity,
    FileEntity,
    FileScaledImageEntity,
} from './file.entities';
import { SqlFileRepository } from './file.repository.sql';

/** See `FeedbackEntitySqlModule` for why this is not a static module. */
@Module({})
export class FilesEntitySqlModule {
    static register(): DynamicModule {
        return {
            module: FilesEntitySqlModule,
            imports: [
                TypeOrmModule.forFeature([
                    FileEntity,
                    FileScaledImageEntity,
                    FileChunkEntity,
                    EntityPropertyEntity,
                ]),
            ],
            providers: [
                { provide: FILE_REPOSITORY, useClass: SqlFileRepository },
                {
                    provide: ENTITY_PROPERTY_REPOSITORY,
                    useClass: SqlEntityPropertyRepository,
                },
            ],
            exports: [FILE_REPOSITORY, ENTITY_PROPERTY_REPOSITORY],
        };
    }
}
