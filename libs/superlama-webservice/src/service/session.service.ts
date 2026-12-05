import { Inject, Injectable } from '@nestjs/common';
import {
    CHAT_SESSION_REPOSITORY,
    type IChatSessionModel as ChatSession,
    type IChatSessionRepository,
} from '@ubs-platform/superlama-repository';
import { ChatSessionDTO } from '@ubs-platform/superlama-common';
import { UserAuthBackendDTO } from '@ubs-platform/users-common';
import { SearchResult } from '@ubs-platform/crud-base-common';

@Injectable()
export class SessionService {
    // public

    constructor(
        @Inject(CHAT_SESSION_REPOSITORY)
        private sessions: IChatSessionRepository,
    ) {}

    async listSessions(
        user: UserAuthBackendDTO,
        size: number,
        page: number,
    ): Promise<SearchResult<ChatSessionDTO>> {
        return (
            await this.sessions.findPageForParticipant(user.id, page, size)
        ).map((a) => this.sessionToDto(a));
    }

    private sessionToDto(a: ChatSession): ChatSessionDTO {
        return {
            _id: a._id,
            creationDate: a.creationDate,
            expirationDate: a.expirationDate,
            llmAnswerStatus: a.llmAnswerStatus,
            moderationNoteWarning: a.moderationNoteWarning,
            userParticipantsIds: a.userParticipantsIds,
            subjectTitle: a.subjectTitle,
        };
    }
}
