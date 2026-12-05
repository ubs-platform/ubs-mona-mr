import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
    CHAT_MESSAGE_REPOSITORY,
    CHAT_SESSION_REPOSITORY,
    type IChatMessageModel as ChatMessage,
    type IChatMessageRepository,
    type IChatSessionRepository,
} from '@ubs-platform/superlama-repository';
import {
    ChatMessageDTO,
    ChatMessageStreamDTO,
    TextAssitantStage,
    UserSendingMessageDto,
} from '@ubs-platform/superlama-common';
import { UserDTO } from '@ubs-platform/users-common';
import { ChatMessageMapper } from '../mapper/chat-message.mapper';
import { Subject } from 'rxjs';
import { LlmOperationService } from './llm-operation.service';
import { ClientKafka } from '@nestjs/microservices';
import { Cron } from '@nestjs/schedule';
import { exec } from 'child_process';
import { ChatResponse } from 'ollama';
import { MICROSERVICE_CLIENT } from '@ubs-platform/microservice-setup-util';

@Injectable()
export class RealtimeChatFeederService {
    // public

    constructor(
        @Inject(CHAT_MESSAGE_REPOSITORY)
        private messages: IChatMessageRepository,
        @Inject(CHAT_SESSION_REPOSITORY)
        private sessions: IChatSessionRepository,
        private chatMapper: ChatMessageMapper,
        private llmOpService: LlmOperationService,
        @Inject(MICROSERVICE_CLIENT) private kafkaClient: ClientKafka,
    ) {}

    @Cron('*/5 * * * * *')
    async handleCron() {
        const parallels = await this.sessions.countByStatus('CONTINUING');
        if (parallels > 0) {
            console.debug('Waiting for complete one');
        } else {
            const waitings = await this.sessions.findByStatus('WAITING');
            if (waitings.length > 0) {
                this.generateAnswer(waitings[0]._id);
            }
        }
    }

    generateAnswer(sessionId: string) {
        return new Promise<void>(async (ok, fail) => {
            try {
                const allMsgs_ =
                    await this.findMessagesBySessionIdPaged(sessionId);
                const lastUserMessage = allMsgs_.find(
                    (a) => a.senderType == 'USER',
                );
                if (lastUserMessage) {
                    await this.setSessionStatus(sessionId, 'CONTINUING');

                    const allMsgs = allMsgs_
                        .reverse()
                        .map((a) => this.chatMapper.messageToDto(a));
                    let assistantMessage = this.messages.newModel({
                        sessionId: sessionId,
                        requestedLlmModel: lastUserMessage.requestedLlmModel,
                        moderationNoteWarning: '',
                        createdAt: new Date(),
                        updatedAt: new Date(),
                        assistantStartedAt: new Date(),
                        senderType: 'ASSISTANT',
                        textAssistantStage: 'ANSWER',
                        thoughtTextContent: '',
                        systemTextContent: '',
                        textContent: '',
                        assistantTargetMessageId: String(lastUserMessage._id),
                    } as Partial<ChatMessage>);
                    assistantMessage = await this.messages.save(assistantMessage);

                    let assistantStage: TextAssitantStage = 'ANSWER';

                    (lastUserMessage.textContent.trim().startsWith('test')
                        ? this.llmOpService.generateTestoResponse(allMsgs)
                        : this.llmOpService.generateResponse(allMsgs)
                    ).subscribe(async (a) => {
                        assistantStage = await this.auditMessage(
                            assistantMessage,
                            sessionId,
                            a,
                            assistantStage,
                        );
                    });
                } else {
                    ok();
                }
            } catch (error: any) {
                fail(error);
            }
        });
    }

    async auditMessage(
        assistantMessage: ChatMessage,
        sessionId: string,
        ollamaChatResponse: ChatResponse,
        assistantStage: TextAssitantStage,
    ): Promise<TextAssitantStage> {
        let data = {
            _id: assistantMessage._id,
            sessionId,
            streamMode: 'APPEND',
            requestedLlmModel: assistantMessage.requestedLlmModel,
            textContent: '',
            thoughtTextContent: '',
            senderType: 'ASSISTANT',
        } as ChatMessageStreamDTO;

        let msg = ollamaChatResponse.message.content || '';
        if (msg.includes('<think>')) {
            assistantStage = 'THINKING';
            msg = '';
        } else if (msg.includes('</think>')) {
            assistantStage = 'ANSWER';
            msg = '';
        } else {
            if (assistantStage == 'ANSWER') {
                data.textContent = msg || '';
            } else if (assistantStage == 'THINKING') {
                data.thoughtTextContent = msg || '';
            }
        }
        data.textAssistantStage = assistantStage;
        this.kafkaClient.emit('llm-result', data);

        if (ollamaChatResponse.done) {
            this.kafkaClient.emit('llm-result', {
                _id: assistantMessage._id,
                tokensPerSecond: 0,
                sessionId,
                requestedLlmModel: assistantMessage.requestedLlmModel,
                textAssistantStage: 'DONE',
                streamMode: 'APPEND',
                senderType: 'ASSISTANT',
            } as ChatMessageStreamDTO);
        }
        return assistantStage;
    }

    async saveGeneratedAnswer(stream: ChatMessageStreamDTO) {
        const msg = await this.messages.findById(stream._id);
        if (msg) {
            if (msg.textAssistantStage != 'DONE') {
                msg.assistantFinishedAt = new Date();
                msg.textAssistantStage = stream.textAssistantStage;
                msg.textContent += stream.textContent || '';
                msg.thoughtTextContent += stream.thoughtTextContent || '';
            } else {
                console.warn(
                    "Session already completed but why come after done i don't know",
                );
            }
            await this.messages.save(msg);

            if (msg.textAssistantStage == 'DONE') {
                // exec(`kdialog --msgbox "Chat statusu tamamlandı"`);
                await this.finishSession(this.chatMapper.messageToDto(msg));
            }
            console.info(msg.textAssistantStage);
        } else {
            throw new NotFoundException('ChatMessage', stream._id);
        }
    }

    async setSessionStatus(
        sessionId: string,
        arg1: 'WAITING' | 'CONTINUING' | 'FINISHED',
    ) {
        const session = (await this.sessions.findById(sessionId))!;
        session.llmAnswerStatus = arg1;
        await this.sessions.save(session);
    }

    async finishSession(assistantMessage: ChatMessageDTO) {
        let subject = '';
        try {
            subject =
                await this.llmOpService.generateTitleLast(assistantMessage);
        } catch (ex) {
            console.error(ex);
            subject = assistantMessage.textContent.substring(0, 10);
        }

        const session = (await this.sessions.findById(assistantMessage.sessionId))!;
        session.llmAnswerStatus = 'FINISHED';
        session.subjectTitle = subject;
        await this.sessions.save(session);
    }

    // async setSessionSubjectTitle(sessionId: string, str: string) {

    //     session.subjectTitle = str;
    //     await session.save();
    // }

    private async findMessagesBySessionIdPaged(
        sessionId: string,
        beforeDate: String | Date = new Date(),
        lastChatMessageId?: String,
    ) {
        return this.messages.findRecentBySession(
            sessionId,
            beforeDate instanceof Date ? beforeDate : String(beforeDate),
            lastChatMessageId ? String(lastChatMessageId) : undefined,
        );
    }
}
