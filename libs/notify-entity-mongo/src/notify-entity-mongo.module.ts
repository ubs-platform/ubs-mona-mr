import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  EMAIL_TEMPLATE_REPOSITORY,
  GLOBAL_VARIABLE_REPOSITORY,
} from '@ubs-platform/notify-repository';
import { EmailTemplate, EmailTemplateSchema } from './email-template.model';
import { GlobalVariable, GlobalVariableSchema } from './global-variable.model';
import { MongoEmailTemplateRepository } from './email-template.repository.mongo';
import { MongoGlobalVariableRepository } from './global-variable.repository.mongo';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EmailTemplate.name, schema: EmailTemplateSchema },
      { name: GlobalVariable.name, schema: GlobalVariableSchema },
    ]),
  ],
  providers: [
    {
      provide: EMAIL_TEMPLATE_REPOSITORY,
      useClass: MongoEmailTemplateRepository,
    },
    {
      provide: GLOBAL_VARIABLE_REPOSITORY,
      useClass: MongoGlobalVariableRepository,
    },
  ],
  exports: [EMAIL_TEMPLATE_REPOSITORY, GLOBAL_VARIABLE_REPOSITORY],
})
export class NotifyEntityMongoModule {}
