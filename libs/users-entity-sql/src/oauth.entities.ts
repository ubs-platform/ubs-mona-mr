import type {
    IOAuthLoginSessionModel,
    IUserOAuthLinkModel,
} from '@ubs-platform/users-repository';
import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { DATE, EXACT, GeneratedIdEntity, REFERENCE, TEXT } from './columns';

@Entity('ubs_user_oauth_link')
@Index(['provider', 'subject'], { unique: true })
export class UserOAuthLinkEntity
    extends GeneratedIdEntity
    implements IUserOAuthLinkModel
{
    @Index()
    @Column(REFERENCE)
    userId!: string;

    @Column({ ...EXACT, length: 64 })
    provider!: string;

    @Column(EXACT)
    subject!: string;

    @Column({ ...EXACT, length: 320, nullable: true })
    email?: string;

    @Column(DATE)
    linkedAt!: Date;

    @Column({ ...DATE, nullable: true })
    lastLoginAt?: Date;
}

@Entity('ubs_oauth_login_session')
export class OAuthLoginSessionEntity implements IOAuthLoginSessionModel {
    /** A secret; the repository creates it. */
    @PrimaryColumn({ ...REFERENCE, nullable: false })
    id!: string;

    get _id(): string {
        return this.id;
    }

    @Column({ ...EXACT, length: 64 })
    provider!: string;

    @Column(EXACT)
    subject!: string;

    @Column({ ...EXACT, length: 320 })
    email!: string;

    @Column(TEXT)
    name?: string;

    @Column(TEXT)
    surname?: string;

    @Column({ type: 'text', nullable: true })
    picture?: string;

    @Column({ ...REFERENCE, nullable: true })
    existingUserId?: string;

    @Column({ type: 'int', default: 0 })
    linkAttempts!: number;

    @Index()
    @Column(DATE)
    expireAfter!: Date;
}
