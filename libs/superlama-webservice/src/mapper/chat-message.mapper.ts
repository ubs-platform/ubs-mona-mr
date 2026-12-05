import { Injectable } from '@nestjs/common';
import type { IChatMessageModel as ChatMessage } from '@ubs-platform/superlama-repository';
import { ChatMessageDTO } from '@ubs-platform/superlama-common';

@Injectable()
export class ChatMessageMapper {
    messageToDto(msgSaved: ChatMessage): ChatMessageDTO {
        return {
            _id: msgSaved._id,
            createdAt: msgSaved.createdAt.toISOString(),
            updatedAt: msgSaved.updatedAt.toISOString(),
            moderationNoteWarning: msgSaved.moderationNoteWarning,
            // can you continue from here?
            requestedLlmModel: msgSaved.requestedLlmModel,
            senderId: msgSaved.senderId,
            senderType: msgSaved.senderType,
            textContent: msgSaved.textContent,
            sessionId: msgSaved.sessionId,
            systemTextContent: msgSaved.systemTextContent,
            thoughtTextContent: msgSaved.thoughtTextContent,
            textAssistantStage: msgSaved.textAssistantStage,
            // assistantTargetMessageId: msgSaved.assistantTargetMessageId,
            // userMessageAnswerStatus: msgSaved.userMessageAnswerStatus,
        } as ChatMessageDTO;
    }
}
