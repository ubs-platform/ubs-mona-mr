import type { UserKind } from '@ubs-platform/users-common';
import type {
    IUserCandidateModel,
    IUserModel,
} from '@ubs-platform/users-repository';
import { Column, CreateDateColumn, Entity, Index } from 'typeorm';
import { DATE, EXACT, GeneratedIdEntity, STRINGS, TEXT } from './columns';

/** Columns shared by users and registration candidates. */
abstract class UserProfileEntity extends GeneratedIdEntity {
    @Column(TEXT)
    passwordEncyripted!: string;

    @Column(TEXT)
    surname!: string;

    @Column(TEXT)
    country!: string;

    @Column(TEXT)
    state!: string;

    @Column(TEXT)
    city!: string;

    @Column(TEXT)
    district!: string;

    @Column(TEXT)
    gender!: string;

    @Column(TEXT)
    pronounce!: string;

    @Column(STRINGS)
    roles!: string[];

    @Column(STRINGS)
    webSites!: string[];

    @Column({ type: 'boolean', default: false })
    active!: boolean;

    @Column({ type: 'boolean', default: false })
    suspended!: boolean;

    @Column({ type: 'text', nullable: true })
    suspendReason!: string;

    @Column({ ...TEXT, length: 32 })
    localeCode!: string;

    /** Uuids have no order; the oldest user comes first, as in Mongo. */
    @CreateDateColumn({ type: 'datetime', precision: 6 })
    createdAt!: Date;
}

@Entity('ubs_user')
export class UserEntity extends UserProfileEntity implements IUserModel {
    @Column({ type: 'varchar', length: 16, default: 'HUMAN' })
    kind!: UserKind;

    @Column({ ...EXACT, unique: true })
    username!: string;

    @Column({ ...EXACT, length: 320, unique: true })
    primaryEmail!: string;

    @Column({ ...TEXT, nullable: false })
    name!: string;

    @Column({ ...EXACT, nullable: true })
    activationKey?: string;

    @Column({ ...DATE, nullable: true })
    activationExpireDate?: Date | null;

    @Column({ type: 'int', default: 0 })
    tokenVersion!: number;
}

/** Empty until the registration form is submitted. */
@Entity('ubs_user_candidate')
export class UserCandidateEntity
    extends UserProfileEntity
    implements IUserCandidateModel
{
    @Index()
    @Column({ ...EXACT, nullable: true })
    username!: string;

    @Index()
    @Column({ ...EXACT, length: 320, nullable: true })
    primaryEmail!: string;

    @Column(TEXT)
    name!: string;

    @Index()
    @Column({ ...EXACT, nullable: true })
    activationKey?: string;

    @Index()
    @Column({ ...DATE, nullable: true })
    expireDate?: Date | null;
}
