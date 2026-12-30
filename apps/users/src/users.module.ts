import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { selectEntityModule, ubsTypeormRootModule } from '@ubs-platform/crud-base-typeorm';
import { UsersWebserviceModule } from '@ubs-platform/users-webservice';

@Module({
    imports: [
        ScheduleModule.forRoot(),
        ...selectEntityModule({
            mongo: () => [
                MongooseModule.forRoot(
                    `mongodb://${process.env.NX_MONGO_USERNAME}:${
                        process.env.NX_MONGO_PASSWORD
                    }@${process.env.NX_MONGO_URL || 'localhost'}/?authMechanism=DEFAULT`,
                    {
                        dbName: process.env.NX_MONGO_DBNAME || 'ubs_users',
                    },
                ),
            ],
            sql: () => [ubsTypeormRootModule()],
        }),
        UsersWebserviceModule,
    ],
})
export class UsersModule {}
