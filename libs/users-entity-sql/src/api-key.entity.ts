import type { IApiKeyModel } from '@ubs-platform/users-repository';
import { Column, Entity, Index } from 'typeorm';
import { DATE, EXACT, GeneratedIdEntity, REFERENCE, STRINGS } from './columns';

@Entity('ubs_api_key')
export class ApiKeyEntity extends GeneratedIdEntity implements IApiKeyModel {
    @Index()
    @Column(REFERENCE)
    userId!: string;

    @Column({ type: 'varchar', length: 255 })
    name!: string;

    @Column({ ...EXACT, length: 32 })
    keyPrefix!: string;

    @Column({ ...EXACT, length: 64, unique: true })
    keyHash!: string;

    @Column(STRINGS)
    scopes!: string[];

    @Column(REFERENCE)
    createdByUserId!: string;

    @Column(DATE)
    createdAt!: Date;

    @Column({ ...DATE, nullable: true })
    expiresAt?: Date;

    @Column({ ...DATE, nullable: true })
    lastUsedAt?: Date;

    @Column({ ...DATE, nullable: true })
    revokedAt?: Date;
}
