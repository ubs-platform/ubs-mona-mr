import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    isUuid,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IApiKeyModel,
    IApiKeyRepository,
} from '@ubs-platform/users-repository';
import { IsNull, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { ApiKeyEntity } from './api-key.entity';

@Injectable()
export class SqlApiKeyRepository
    extends TypeormRepositoryWrap<ApiKeyEntity>
    implements IApiKeyRepository
{
    constructor(
        @InjectRepository(ApiKeyEntity) repository: Repository<ApiKeyEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'DESC' } });
    }

    async create(fields: Omit<IApiKeyModel, '_id'>): Promise<ApiKeyEntity> {
        return this.saveModel(this.repository.create(fields));
    }

    async findActiveByHash(
        keyHash: string,
        now: Date,
    ): Promise<ApiKeyEntity | null> {
        const unrevoked = { keyHash: exactly(keyHash), revokedAt: IsNull() };
        return this.findOne([
            { ...unrevoked, expiresAt: IsNull() },
            { ...unrevoked, expiresAt: MoreThan(now) },
        ]);
    }

    async listForUser(userId: string): Promise<ApiKeyEntity[]> {
        return this.find({ userId: exactly(userId) });
    }

    async revoke(
        id: any,
        userId: string,
        now: Date,
    ): Promise<ApiKeyEntity | null> {
        if (!isUuid(id)) return null;
        const key = { id, userId: exactly(userId) };
        await this.repository.update(
            { ...key, revokedAt: IsNull() },
            { revokedAt: now },
        );
        return this.findOne(key);
    }

    async touch(id: any, now: Date, staleBefore: Date): Promise<void> {
        if (!isUuid(id)) return;
        await this.repository
            .createQueryBuilder()
            .update()
            .set({ lastUsedAt: now })
            .where([
                { id, lastUsedAt: IsNull() },
                { id, lastUsedAt: LessThanOrEqual(staleBefore) },
            ])
            .execute();
    }
}
