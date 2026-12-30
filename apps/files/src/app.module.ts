import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { selectEntityModule, ubsTypeormRootModule } from '@ubs-platform/crud-base-typeorm';
import { FilesWebserviceModule } from '@ubs-platform/files-webservice';
import { MicroservicesCommonModule } from 'libs/microservice-setup-util/src/microservices-common.module';

@Module({
    imports: [
        ScheduleModule.forRoot(),
        selectEntityModule({
            mongo: () =>
                MongooseModule.forRoot(
                    `mongodb://${process.env.NX_MONGO_USERNAME}:${process.env.NX_MONGO_PASSWORD
                    }@${process.env.NX_MONGO_URL || 'localhost'}/?authMechanism=DEFAULT`,
                    {
                        dbName: process.env.NX_MONGO_DBNAME || 'ubs_files',
                    },
                ),
            sql: () => ubsTypeormRootModule(),
        }),
        FilesWebserviceModule,

    ],
    exports: [
    ],
})
export class AppModule {}
