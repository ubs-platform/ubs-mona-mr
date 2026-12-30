import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { selectEntityModule, ubsTypeormRootModule } from '@ubs-platform/crud-base-typeorm';
import { FeedbackWebserviceModule } from '@ubs-platform/feedback-webservice';
import { MicroservicesCommonModule } from 'libs/microservice-setup-util/src/microservices-common.module';

@Module({
    imports: [
        selectEntityModule({
            mongo: () =>
                MongooseModule.forRoot(
                    `mongodb://${process.env.NX_MONGO_USERNAME}:${
                        process.env.NX_MONGO_PASSWORD
                    }@${process.env.NX_MONGO_URL || 'localhost'}/?authMechanism=DEFAULT`,
                    {
                        dbName: process.env.NX_MONGO_DBNAME || 'ubs_users',
                    },
                ),
            sql: () => ubsTypeormRootModule(),
        }),
        FeedbackWebserviceModule,
        MicroservicesCommonModule

    ],
    exports: [
        MicroservicesCommonModule
    ],
    controllers: [],
    providers: [],
})
export class AppModule {}
