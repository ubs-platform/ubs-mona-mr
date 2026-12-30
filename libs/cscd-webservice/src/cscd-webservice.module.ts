import { Module } from '@nestjs/common';
import { CscdWebserviceService } from './service/cscd-webservice.service';
import { selectEntityModule } from '@ubs-platform/crud-base-typeorm';
import { CscdEntityMongoModule } from '@ubs-platform/cscd-entity-mongo';
import { CscdEntitySqlModule } from '@ubs-platform/cscd-entity-sql';
import { CscdController } from './controller/cscd.controller';
import { CacheManagerService } from '@ubs-platform/cache-manager';

@Module({
  controllers: [CscdController],
  providers: [CscdWebserviceService, CacheManagerService],
  exports: [CscdWebserviceService],
  imports: [
    selectEntityModule({
      mongo: () => CscdEntityMongoModule,
      sql: () => CscdEntitySqlModule.register(),
    }),
  ],
})
export class CscdWebserviceModule {}
