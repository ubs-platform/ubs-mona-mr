import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
    CHAT_MESSAGE_REPOSITORY,
    CHAT_SESSION_REPOSITORY,
    type IChatMessageModel as ChatMessage,
    type IChatMessageRepository,
    type IChatSessionModel as ChatSession,
    type IChatSessionRepository,
} from '@ubs-platform/superlama-repository';
import {
    UserSendingMessageDto,
} from '@ubs-platform/superlama-common';
import { UserDTO } from '@ubs-platform/users-common';
import { ChatMessageMapper } from '../mapper/chat-message.mapper';

@Injectable()
export class RealtimeChatService {
    // public

    constructor(
        @Inject(CHAT_MESSAGE_REPOSITORY)
        private messages: IChatMessageRepository,
        @Inject(CHAT_SESSION_REPOSITORY)
        private sessions: IChatSessionRepository,
        private chatMapper: ChatMessageMapper,
    ) {}

    async insertUserMessage(dto: UserSendingMessageDto, user: UserDTO) {
        let session: ChatSession;
        if (dto.newSession) {
            session = this.sessions.newModel({
                userParticipantsIds: [user.id],
                moderationNoteWarning: '',
            });
        } else {
            session = await this.findSessionForParticipant(dto.sessionId, user.id);
        }
        session.llmAnswerStatus = 'WAITING';
        await this.sessions.save(session);

        const message = this.messages.newModel({
            sessionId: session._id,
            moderationNoteWarning: '',
            createdAt: new Date(),
            updatedAt: new Date(),
            senderType: 'USER',
            requestedLlmModel: dto.selectedLlm,
            textAssistantStage: '',
            thoughtTextContent: '',
            senderId: user.id,
            systemTextContent: '',
            textContent: dto.message,
        } as Partial<ChatMessage>);
        const msgSaved = await this.messages.save(message);
        const msgDto = await this.chatMapper.messageToDto(msgSaved);

        // add queue
        return msgDto;
    }

    /**
     * The session if the user takes part in it. A session of another user is
     * reported as missing, so its existence is not revealed.
     */
    async findSessionForParticipant(sessionId: string | undefined, userId: string) {
        const session = sessionId ? await this.sessions.findById(sessionId) : null;
        if (!session || !session.userParticipantsIds?.includes(userId)) {
            throw new NotFoundException('ChatSession');
        }
        return session;
    }

    async findMessagesBySessionId(sessionId: string) {
        return this.messages.findBySession(sessionId);
    }

    async findMessagesBySessionIdPaged(
        userId: string,
        sessionId: string,
        beforeDate: String | Date = new Date(),
        lastChatMessageId?: String,
    ) {
        await this.findSessionForParticipant(sessionId, userId);
        const msgs = await this.messages.findRecentBySession(
            sessionId,
            beforeDate instanceof Date ? beforeDate : String(beforeDate),
            lastChatMessageId ? String(lastChatMessageId) : undefined,
        );
        return msgs.map((a) => this.chatMapper.messageToDto(a));
    }
}
