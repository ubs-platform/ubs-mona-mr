import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FileModel, FileSchema } from './file.schema';
import { EntityProperty, EntityPropertySchema } from './entity-property.schema';
import {
  ENTITY_PROPERTY_REPOSITORY,
  FILE_REPOSITORY,
} from '@ubs-platform/files-repository';
import { MongoFileRepository } from './file.repository.mongo';
import { MongoEntityPropertyRepository } from './entity-property.repository.mongo';

const REPOSITORIES = [
  { provide: FILE_REPOSITORY, useClass: MongoFileRepository },
  { provide: ENTITY_PROPERTY_REPOSITORY, useClass: MongoEntityPropertyRepository },
];

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FileModel.name, schema: FileSchema },
      { name: EntityProperty.name, schema: EntityPropertySchema },
    ]),
  ],
  providers: REPOSITORIES,
  exports: REPOSITORIES.map((r) => r.provide),
})
export class FilesEntityMongoModule {}
