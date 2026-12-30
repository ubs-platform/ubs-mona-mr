import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { ubsDatabaseDriver, ubsTypeormRootModule } from '@ubs-platform/crud-base-typeorm';
import { UsersWebserviceModule } from '@ubs-platform/users-webservice';

@Module({
    imports: [
        ScheduleModule.forRoot(),
        MongooseModule.forRoot(
            `mongodb://${process.env.NX_MONGO_USERNAME}:${
                process.env.NX_MONGO_PASSWORD
            }@${process.env.NX_MONGO_URL || 'localhost'}/?authMechanism=DEFAULT`,
            {
                dbName: process.env.NX_MONGO_DBNAME || 'ubs_users',
            },
        ),
        // Ownerships have no SQL implementation yet, so Mongo stays open.
        ...(ubsDatabaseDriver() === 'mongo' ? [] : [ubsTypeormRootModule()]),
        UsersWebserviceModule,
    ],
})
export class UsersModule {}
