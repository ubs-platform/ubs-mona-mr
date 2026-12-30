import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
    EMAIL_TEMPLATE_REPOSITORY,
    GLOBAL_VARIABLE_REPOSITORY,
} from '@ubs-platform/notify-repository';
import { EmailTemplateEntity } from './email-template.entity';
import { SqlEmailTemplateRepository } from './email-template.repository.sql';
import { GlobalVariableEntity } from './global-variable.entity';
import { SqlGlobalVariableRepository } from './global-variable.repository.sql';

/** See `FeedbackEntitySqlModule` for why this is not a static module. */
@Module({})
export class NotifyEntitySqlModule {
    static register(): DynamicModule {
        return {
            module: NotifyEntitySqlModule,
            imports: [
                TypeOrmModule.forFeature([
                    EmailTemplateEntity,
                    GlobalVariableEntity,
                ]),
            ],
            providers: [
                {
                    provide: EMAIL_TEMPLATE_REPOSITORY,
                    useClass: SqlEmailTemplateRepository,
                },
                {
                    provide: GLOBAL_VARIABLE_REPOSITORY,
                    useClass: SqlGlobalVariableRepository,
                },
            ],
            exports: [EMAIL_TEMPLATE_REPOSITORY, GLOBAL_VARIABLE_REPOSITORY],
        };
    }
}
