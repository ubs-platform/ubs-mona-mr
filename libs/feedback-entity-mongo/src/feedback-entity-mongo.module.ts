import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { USER_MESSAGE_REPOSITORY } from '@ubs-platform/feedback-repository';
import { UserMessage, UserMessageSchema } from './user-message.model';
import { MongoUserMessageRepository } from './user-message.repository.mongo';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserMessage.name, schema: UserMessageSchema },
    ]),
  ],
  providers: [
    { provide: USER_MESSAGE_REPOSITORY, useClass: MongoUserMessageRepository },
  ],
  exports: [USER_MESSAGE_REPOSITORY],
})
export class FeedbackEntityMongoModule {}
