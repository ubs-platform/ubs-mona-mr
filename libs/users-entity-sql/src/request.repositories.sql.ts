import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    isUuid,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IEmailChangeRequestModel,
    IEmailChangeRequestRepository,
    IPwResetRequestRepository,
} from '@ubs-platform/users-repository';
import { randomUUID } from 'crypto';
import { LessThan, MoreThan, Repository } from 'typeorm';
import {
    EmailChangeRequestEntity,
    PwResetRequestEntity,
} from './request.entities';

@Injectable()
export class SqlEmailChangeRequestRepository
    extends TypeormRepositoryWrap<EmailChangeRequestEntity>
    implements IEmailChangeRequestRepository
{
    constructor(
        @InjectRepository(EmailChangeRequestEntity)
        repository: Repository<EmailChangeRequestEntity>,
    ) {
        super(repository);
    }

    newModel(): EmailChangeRequestEntity {
        return this.repository.create();
    }

    async save(
        model: IEmailChangeRequestModel,
    ): Promise<EmailChangeRequestEntity> {
        return this.saveModel(model as EmailChangeRequestEntity);
    }

    async findForUser(
        id: any,
        userId: string,
    ): Promise<EmailChangeRequestEntity | null> {
        return isUuid(id)
            ? this.findOne({ id, userId: exactly(userId) })
            : null;
    }

    async deleteExpired(now: Date): Promise<void> {
        await this.repository.delete({ expireAfter: LessThan(now) });
    }
}

@Injectable()
export class SqlPwResetRequestRepository implements IPwResetRequestRepository {
    constructor(
        @InjectRepository(PwResetRequestEntity)
        private readonly requests: Repository<PwResetRequestEntity>,
    ) {}

    async create(
        userId: string,
        expireAfter: Date,
    ): Promise<PwResetRequestEntity> {
        const request = this.requests.create({
            id: randomUUID(),
            userId,
            expireAfter,
        });
        await this.requests.insert(request);
        return request;
    }

    async findActive(
        id: string,
        now: Date,
    ): Promise<PwResetRequestEntity | null> {
        return this.requests.findOneBy({
            id: exactly(id),
            expireAfter: MoreThan(now),
        });
    }

    async deleteById(id: string): Promise<void> {
        await this.requests.delete({ id: exactly(id) });
    }

    async deleteExpiredOrForUser(now: Date, userId?: string): Promise<void> {
        await this.deleteExpired(now);
        if (userId) await this.requests.delete({ userId: exactly(userId) });
    }

    async deleteExpired(now: Date): Promise<void> {
        await this.requests.delete({ expireAfter: LessThan(now) });
    }
}
