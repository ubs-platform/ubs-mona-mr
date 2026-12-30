import { Module } from '@nestjs/common';
import { MailerModule, MailerOptions } from '@nestjs-modules/mailer';
import { UserMicroserviceHelperModule } from '@ubs-platform/users-microservice-helper';
import { selectEntityModule } from '@ubs-platform/crud-base-typeorm';
import { NotifyEntityMongoModule } from '@ubs-platform/notify-entity-mongo';
import { NotifyEntitySqlModule } from '@ubs-platform/notify-entity-sql';
import { EmailTemplateController } from './controller/email-template.controller';
import { GlobalVariableController } from './controller/global-variable.controller';
import { EmailController } from './controller/email-operation.controller';
import { EmailTemplateService } from './service/email-template.service';
import { GlobalVariableService } from './service/global-variable.service';
import { EmailService } from './service/email.service';
import { smtpUrl } from './util/smtp-url';

@Module({
  imports: [
    selectEntityModule({
      mongo: () => NotifyEntityMongoModule,
      sql: () => NotifyEntitySqlModule.register(),
    }),
    UserMicroserviceHelperModule,
    MailerModule.forRoot({
      transport: smtpUrl(),
      // nodemailer 10'un kendi tipleri mailer'ın `defaults` tipinde `from`u göstermiyor; çalışma zamanında geçerli.
      defaults: {
        from: process.env.UNOTIFY_MAIL_FROM,
      } as MailerOptions['defaults'],
    }),
  ],
  controllers: [EmailTemplateController, GlobalVariableController, EmailController],
  providers: [EmailTemplateService, GlobalVariableService, EmailService],
  exports: [EmailTemplateService, GlobalVariableService, EmailService],
})
export class NotifyWebserviceModule {}
