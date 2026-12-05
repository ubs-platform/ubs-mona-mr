import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Sse,
    UseGuards,
    MessageEvent,
    Query,
    UnauthorizedException,
} from '@nestjs/common';
import { RealtimeChatService } from '../service/realtime-chat.service';
import {
    CurrentUser,
    JwtAuthGuard,
} from '@ubs-platform/users-microservice-helper';
import { UserDTO } from '@ubs-platform/users-common';
import {
    ChatMessageStreamDTO,
    UserSendingMessageDto,
} from '@ubs-platform/superlama-common';
import { filter, interval, map, Observable, Subject } from 'rxjs';
import { LegacyEventPattern } from '@ubs-platform/microservice-setup-util';
import { RealtimeChatFeederService } from '../service/realtime-chat-feeder.service';
import { createListenTicket, verifyListenTicket } from '../util/listen-ticket';

@Controller('realtime-chat')
export class RealtimeChatController {
    sessionListenStreams = new Subject<ChatMessageStreamDTO>();
    /**
     *
     */
    constructor(
        private realtimeChatService: RealtimeChatService,
        private rcsFeeder: RealtimeChatFeederService,
    ) {}

    @UseGuards(JwtAuthGuard)
    @Post()
    async insertUserMessage(
        @Body() message: UserSendingMessageDto,
        @CurrentUser() user: UserDTO,
    ) {
        return await this.realtimeChatService.insertUserMessage(message, user);
    }

    @UseGuards(JwtAuthGuard)
    @Get()
    async findMessagesBySessionIdPaged(
        @CurrentUser() user: UserDTO,
        @Query('sessionId') sessionId: string,
        @Query('beforeDate') beforeDate?: string,
        @Query('lastChatMessageId') lastChatMessageId?: string,
    ) {
        return await this.realtimeChatService.findMessagesBySessionIdPaged(
            user.id,
            sessionId,
            beforeDate,
            lastChatMessageId,
        );
    }

    @LegacyEventPattern('llm-result')
    async llmResulting(a: ChatMessageStreamDTO) {
        await this.rcsFeeder.saveGeneratedAnswer(a);
        await this.sessionListenStreams.next(a);
    }

    /** A short-lived ticket for `session/:id/listen`, which cannot send the JWT. */
    @UseGuards(JwtAuthGuard)
    @Post('session/:id/listen-ticket')
    async createListenTicket(
        @Param('id') sessionId: string,
        @CurrentUser() user: UserDTO,
    ) {
        await this.realtimeChatService.findSessionForParticipant(sessionId, user.id);
        return { ticket: createListenTicket(sessionId, user.id) };
    }

    @Sse('session/:id/listen')
    sse(
        @Param('id') sessionId: string,
        @Query('ticket') ticket?: string,
    ): Observable<MessageEvent> {
        if (!verifyListenTicket(ticket, sessionId)) {
            throw new UnauthorizedException('invalid-listen-ticket');
        }
        return this.sessionListenStreams.pipe(
            filter((a) => a.sessionId == sessionId),
            map((a) => ({
                data: a as ChatMessageStreamDTO,
            })),
        );
    }

    // @method is not needed here since we're not extending any class
}
