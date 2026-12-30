import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { USER_MESSAGE_REPOSITORY } from '@ubs-platform/feedback-repository';
import { UserMessageEntity } from './user-message.entity';
import { SqlUserMessageRepository } from './user-message.repository.sql';

/**
 * Uses the application's default TypeORM connection, which needs
 * `autoLoadEntities: true`.
 */
@Module({})
export class FeedbackEntitySqlModule {
    // Not a static import list: forFeature registers the entity for
    // autoLoadEntities as soon as it is called, even if Mongo is in use.
    static register(): DynamicModule {
        return {
            module: FeedbackEntitySqlModule,
            imports: [TypeOrmModule.forFeature([UserMessageEntity])],
            providers: [
                {
                    provide: USER_MESSAGE_REPOSITORY,
                    useClass: SqlUserMessageRepository,
                },
            ],
            exports: [USER_MESSAGE_REPOSITORY],
        };
    }
}
