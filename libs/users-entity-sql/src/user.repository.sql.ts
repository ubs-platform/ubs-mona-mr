import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    exactly,
    exceptId,
    isUuid,
    TypeormRepositoryWrap,
} from '@ubs-platform/crud-base-typeorm';
import type {
    IUserModel,
    IUserRepository,
} from '@ubs-platform/users-repository';
import { Not, Repository } from 'typeorm';
import { UserEntity } from './user.entity';

@Injectable()
export class SqlUserRepository
    extends TypeormRepositoryWrap<UserEntity>
    implements IUserRepository
{
    constructor(
        @InjectRepository(UserEntity) repository: Repository<UserEntity>,
    ) {
        super(repository, { defaultOrder: { createdAt: 'ASC' } });
    }

    newModel(): UserEntity {
        return Object.assign(this.repository.create(), {
            kind: 'HUMAN' as const,
            roles: [],
            webSites: [],
            active: false,
            suspended: false,
            tokenVersion: 0,
        });
    }

    async findPage(page: number | string, size: number | string) {
        return this.modelSearch(size, page, {});
    }

    async findById(id: any): Promise<UserEntity | null> {
        return isUuid(id) ? super.findById(id) : null;
    }

    async count(): Promise<number> {
        return this.repository.count();
    }

    async findServiceAccounts(): Promise<UserEntity[]> {
        const accounts = await this.repository.find({
            where: { kind: 'SERVICE' },
            order: { name: 'ASC', id: 'ASC' },
        });
        return accounts.map((account) => this.track(account));
    }

    async findServiceAccount(id: any): Promise<UserEntity | null> {
        return isUuid(id) ? this.findOne({ id, kind: 'SERVICE' }) : null;
    }

    async findByUsernameOrEmail(
        username: string,
        email: string,
    ): Promise<UserEntity[]> {
        return this.find([
            { username: exactly(username) },
            { primaryEmail: exactly(email) },
        ]);
    }

    async findOneByLogin(login: string): Promise<UserEntity | null> {
        const kind = Not('SERVICE');
        const [found] = await this.find([
            { kind, username: exactly(login) },
            { kind, primaryEmail: exactly(login) },
        ]);
        return found ?? null;
    }

    async findByEmailExcludingId(
        email: string,
        excludeId: any,
    ): Promise<UserEntity[]> {
        return this.find({
            primaryEmail: exactly(email),
            ...exceptId(excludeId),
        });
    }

    async findOneByEmail(email: string): Promise<UserEntity | null> {
        return this.findOne({ primaryEmail: exactly(email) });
    }

    async existsByUsername(username: string): Promise<boolean> {
        return this.repository.existsBy({ username: exactly(username) });
    }

    async hasRoleOrAdmin(userId: string, role: string): Promise<boolean> {
        const user = await this.findById(userId);
        return !!user?.roles.some((r) => r === 'ADMIN' || r === role);
    }

    async findTokenVersion(id: any): Promise<number | undefined> {
        return (await this.findById(id))?.tokenVersion;
    }

    async incrementTokenVersion(id: any): Promise<number | null> {
        if (!isUuid(id)) return null;
        // The update locks the row, so the version read is the one it wrote.
        return this.repository.manager.transaction(async (manager) => {
            await manager.increment(UserEntity, { id }, 'tokenVersion', 1);
            const user = await manager.findOne(UserEntity, {
                select: { id: true, tokenVersion: true },
                where: { id },
            });
            return user ? user.tokenVersion : null;
        });
    }

    async save(model: IUserModel): Promise<UserEntity> {
        const user = model as UserEntity;
        const required: (keyof UserEntity)[] = [
            'username',
            'primaryEmail',
            'name',
        ];
        if (user.kind !== 'SERVICE') required.push('surname');
        for (const field of required) {
            if (!user[field]) throw new Error(`User ${field} is required`);
        }
        return this.saveModel(user);
    }

    async deleteById(id: any): Promise<void> {
        if (isUuid(id)) await super.deleteById(id);
    }
}
