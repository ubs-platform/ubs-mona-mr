import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    likeContains,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type { IUserMessageSearch } from '@ubs-platform/feedback-common';
import type {
    IUserMessageRepository,
    UserMessageStatus,
} from '@ubs-platform/feedback-repository';
import {
    Between,
    FindOptionsWhere,
    LessThanOrEqual,
    MoreThanOrEqual,
    Repository,
} from 'typeorm';
import { UserMessageEntity } from './user-message.entity';

@Injectable()
export class SqlUserMessageRepository
    extends TypeormRepositoryWrap<UserMessageEntity>
    implements IUserMessageRepository
{
    constructor(
        @InjectRepository(UserMessageEntity)
        repository: Repository<UserMessageEntity>,
    ) {
        super(repository, { defaultOrder: { creationDate: 'ASC' } });
    }

    newModel(): UserMessageEntity {
        return this.repository.create();
    }

    async resolve(
        id: string,
        reply: string,
    ): Promise<UserMessageEntity | null> {
        const message = await this.findById(id);
        if (!message) return null;
        message.reply = reply;
        message.status = 'RESOLVED';
        return this.saveModel(message);
    }

    async searchQuery(
        s?: Partial<IUserMessageSearch>,
    ): Promise<FindOptionsWhere<UserMessageEntity>> {
        const where: FindOptionsWhere<UserMessageEntity> = {};
        if (!s) return where;

        if (s._id) where.id = String(s._id);
        if (s.firstName) where.firstName = likeContains(s.firstName);
        if (s.lastName) where.lastName = likeContains(s.lastName);
        if (s.message) where.message = likeContains(s.message);
        if (s.phoneNumber) where.phoneNumber = likeContains(s.phoneNumber);
        if (s.summary) where.summary = likeContains(s.summary);
        if (s.type) where.type = String(s.type);
        if (s.status) where.status = String(s.status) as UserMessageStatus;

        const from = s.creationDateGte && new Date(s.creationDateGte);
        const to = s.creationDateLte && new Date(s.creationDateLte);
        if (from && to) where.creationDate = Between(from, to);
        else if (from) where.creationDate = MoreThanOrEqual(from);
        else if (to) where.creationDate = LessThanOrEqual(to);
        return where;
    }
}
