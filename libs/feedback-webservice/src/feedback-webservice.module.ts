import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';
import { UserMicroserviceHelperModule } from '@ubs-platform/users-microservice-helper';
import { MicroservicesCommonModule, MicroserviceSetupUtil } from '@ubs-platform/microservice-setup-util';
import { selectEntityModule } from '@ubs-platform/crud-base-typeorm';
import { FeedbackEntityMongoModule } from '@ubs-platform/feedback-entity-mongo';
import { FeedbackEntitySqlModule } from '@ubs-platform/feedback-entity-sql';
import { UserMessageController } from './controller/user-messages.controller';
import { UserMessageService } from './service/user-message.service';
import { EmailService } from './service/email.service';

@Module({
  imports: [
    selectEntityModule({
      mongo: () => FeedbackEntityMongoModule,
      sql: () => FeedbackEntitySqlModule.register(),
    }),
    UserMicroserviceHelperModule,
    MicroservicesCommonModule
    // ClientsModule.register([MicroserviceSetupUtil.setupClient('', 'KAFKA_CLIENT')]),
  ],
  controllers: [UserMessageController],
  providers: [UserMessageService, EmailService],
  exports: [UserMessageService],
})
export class FeedbackWebserviceModule {}
