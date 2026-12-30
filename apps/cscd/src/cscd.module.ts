import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { selectEntityModule, ubsTypeormRootModule } from '@ubs-platform/crud-base-typeorm';
import { CscdWebserviceModule } from '@ubs-platform/cscd-webservice';

@Module({
  imports: [
    selectEntityModule({
      mongo: () =>
        MongooseModule.forRoot(
          `mongodb://${process.env.NX_MONGO_USERNAME}:${process.env.NX_MONGO_PASSWORD
          }@${process.env.NX_MONGO_URL || 'localhost'}/?authMechanism=DEFAULT`,
          {
            dbName: process.env.NX_MONGO_DBNAME || 'ubs_cscd',
          },
        ),
      sql: () => ubsTypeormRootModule(),
    }),
    CscdWebserviceModule,
  ],
  controllers: [],
  providers: [],
})
export class CscdModule { }
