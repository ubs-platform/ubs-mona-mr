import type {
    IEmailChangeRequestModel,
    IPwResetRequestModel,
} from '@ubs-platform/users-repository';
import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { DATE, EXACT, GeneratedIdEntity, REFERENCE } from './columns';

@Entity('ubs_email_change_request')
export class EmailChangeRequestEntity
    extends GeneratedIdEntity
    implements IEmailChangeRequestModel
{
    @Column(REFERENCE)
    userId!: string;

    @Column({ ...EXACT, length: 320 })
    newEmail!: string;

    @Column(EXACT)
    code!: string;

    @Index()
    @Column(DATE)
    expireAfter!: Date;
}

@Entity('ubs_pw_reset_request')
export class PwResetRequestEntity implements IPwResetRequestModel {
    /** A secret, see {@link IPwResetRequestModel}; the repository creates it. */
    @PrimaryColumn({ ...REFERENCE, nullable: false })
    id!: string;

    get _id(): string {
        return this.id;
    }

    @Index()
    @Column(REFERENCE)
    userId!: string;

    @Index()
    @Column(DATE)
    expireAfter!: Date;
}
