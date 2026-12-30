import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    exceptId,
    isUuid,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IOAuthLoginSessionModel,
    IOAuthLoginSessionRepository,
    IUserOAuthLinkModel,
    IUserOAuthLinkRepository,
} from '@ubs-platform/users-repository';
import { randomUUID } from 'crypto';
import { IsNull, LessThanOrEqual, MoreThan, Not, Repository } from 'typeorm';
import { OAuthLoginSessionEntity, UserOAuthLinkEntity } from './oauth.entities';

@Injectable()
export class SqlUserOAuthLinkRepository
    extends TypeormRepositoryWrap<UserOAuthLinkEntity>
    implements IUserOAuthLinkRepository
{
    constructor(
        @InjectRepository(UserOAuthLinkEntity)
        repository: Repository<UserOAuthLinkEntity>,
    ) {
        super(repository, { defaultOrder: { linkedAt: 'ASC' } });
    }

    async findByProviderSubject(
        provider: string,
        subject: string,
    ): Promise<UserOAuthLinkEntity | null> {
        return this.findOne({
            provider: exactly(provider),
            subject: exactly(subject),
        });
    }

    async findForUser(
        id: any,
        userId: string,
    ): Promise<UserOAuthLinkEntity | null> {
        return isUuid(id)
            ? this.findOne({ id, userId: exactly(userId) })
            : null;
    }

    async listForUser(userId: string): Promise<UserOAuthLinkEntity[]> {
        return this.find({ userId: exactly(userId) });
    }

    async countForUserExcept(userId: string, excludeId: any): Promise<number> {
        return this.repository.countBy({
            userId: exactly(userId),
            ...exceptId(excludeId),
        });
    }

    async create(
        fields: Omit<IUserOAuthLinkModel, '_id'>,
    ): Promise<UserOAuthLinkEntity> {
        return this.saveModel(this.repository.create(fields));
    }

    async save(model: IUserOAuthLinkModel): Promise<UserOAuthLinkEntity> {
        return this.saveModel(model as UserOAuthLinkEntity);
    }

    async deleteById(id: any): Promise<void> {
        if (isUuid(id)) await super.deleteById(id);
    }
}

@Injectable()
export class SqlOAuthLoginSessionRepository implements IOAuthLoginSessionRepository {
    constructor(
        @InjectRepository(OAuthLoginSessionEntity)
        private readonly sessions: Repository<OAuthLoginSessionEntity>,
    ) {}

    /** Mongo does this with a TTL index. The sessions hold personal data. */
    @Cron('0 */5 * * * *')
    async deleteExpired(): Promise<void> {
        await this.sessions.delete({
            expireAfter: LessThanOrEqual(new Date()),
        });
    }

    async create(
        fields: Omit<IOAuthLoginSessionModel, '_id' | 'linkAttempts'>,
    ): Promise<OAuthLoginSessionEntity> {
        const session = this.sessions.create({
            ...fields,
            id: randomUUID(),
            linkAttempts: 0,
        });
        await this.sessions.insert(session);
        return session;
    }

    async findActive(
        key: string,
        now: Date,
    ): Promise<OAuthLoginSessionEntity | null> {
        return this.sessions.findOneBy({
            id: exactly(key),
            expireAfter: MoreThan(now),
        });
    }

    async incrementLinkAttempt(
        key: string,
        now: Date,
    ): Promise<OAuthLoginSessionEntity | null> {
        // The update locks the row, so every request sees its own count.
        return this.sessions.manager.transaction(async (manager) => {
            const { affected } = await manager.increment(
                OAuthLoginSessionEntity,
                {
                    id: exactly(key),
                    existingUserId: Not(IsNull()),
                    expireAfter: MoreThan(now),
                },
                'linkAttempts',
                1,
            );
            if (!affected) return null;
            return manager.findOneBy(OAuthLoginSessionEntity, {
                id: exactly(key),
            });
        });
    }

    async deleteById(key: string): Promise<void> {
        await this.sessions.delete({ id: exactly(key) });
    }
}
