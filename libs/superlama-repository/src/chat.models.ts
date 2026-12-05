import type {
    ChatMessageSenderType,
    TextAssitantStage,
} from '@ubs-platform/superlama-common';

export type LlmAnswerStatus = 'WAITING' | 'CONTINUING' | 'FINISHED';

export interface IChatSessionModel {
    _id?: any;
    userParticipantsIds: string[];
    moderationNoteWarning: string;
    subjectTitle: string;
    creationDate: Date;
    expirationDate: Date;
    llmAnswerStatus: LlmAnswerStatus;
}

export interface IChatMessageModel {
    _id?: any;
    createdAt: Date;
    updatedAt: Date;
    assistantStartedAt: Date;
    assistantFinishedAt: Date;
    tokensPerSecond: number;
    textContent: string;
    requestedLlmModel: string;
    thoughtTextContent: string;
    textAssistantStage: TextAssitantStage;
    systemTextContent: string;
    senderType: ChatMessageSenderType;
    senderId: string;
    sessionId: string;
    moderationNoteWarning: string;
    /** For an assistant message: the user message it answers. */
    assistantTargetMessageId?: string;
}
