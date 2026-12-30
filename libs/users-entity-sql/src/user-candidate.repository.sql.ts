import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    exceptId,
    isUuid,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IUserCandidateModel,
    IUserCandidateRepository,
} from '@ubs-platform/users-repository';
import { LessThan, Repository } from 'typeorm';
import { UserCandidateEntity } from './user.entity';

@Injectable()
export class SqlUserCandidateRepository
    extends TypeormRepositoryWrap<UserCandidateEntity>
    implements IUserCandidateRepository
{
    constructor(
        @InjectRepository(UserCandidateEntity)
        repository: Repository<UserCandidateEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'ASC' } });
    }

    newModel(): UserCandidateEntity {
        return Object.assign(this.repository.create(), {
            roles: [],
            webSites: [],
            active: false,
            suspended: false,
        });
    }

    async findById(id: any): Promise<UserCandidateEntity | null> {
        return isUuid(id) ? super.findById(id) : null;
    }

    async findByActivationKey(
        activationKey: string,
    ): Promise<UserCandidateEntity | null> {
        return this.findOne({ activationKey: exactly(activationKey) });
    }

    async findConflicting(
        username: string,
        email: string,
        excludeId: any,
    ): Promise<UserCandidateEntity[]> {
        const others = exceptId(excludeId);
        return this.find([
            { username: exactly(username), ...others },
            { primaryEmail: exactly(email), ...others },
        ]);
    }

    async save(model: IUserCandidateModel): Promise<UserCandidateEntity> {
        return this.saveModel(model as UserCandidateEntity);
    }

    async deleteById(id: any): Promise<void> {
        if (isUuid(id)) await super.deleteById(id);
    }

    async deleteExpired(now: Date): Promise<void> {
        await this.repository.delete({ expireDate: LessThan(now) });
    }
}
