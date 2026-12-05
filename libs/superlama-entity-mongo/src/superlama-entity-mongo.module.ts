import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatMessage, ChatMessageSchema } from './chat-message-model';
import { ChatSession, ChatSessionSchema } from './chat-session.model';
import {
  CHAT_MESSAGE_REPOSITORY,
  CHAT_SESSION_REPOSITORY,
} from '@ubs-platform/superlama-repository';
import {
  MongoChatMessageRepository,
  MongoChatSessionRepository,
} from './chat.repository.mongo';

const REPOSITORIES = [
  { provide: CHAT_SESSION_REPOSITORY, useClass: MongoChatSessionRepository },
  { provide: CHAT_MESSAGE_REPOSITORY, useClass: MongoChatMessageRepository },
];

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChatMessage.name, schema: ChatMessageSchema },
      { name: ChatSession.name, schema: ChatSessionSchema },
    ]),
  ],
  providers: REPOSITORIES,
  exports: REPOSITORIES.map((r) => r.provide),
})
export class SuperlamaEntityMongoModule {}
