import type { IFileMetaDto } from '@ubs-platform/feedback-common';
import type {
    IUserMessageModel,
    UserMessageStatus,
} from '@ubs-platform/feedback-repository';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('ubs_user_message')
export class UserMessageEntity implements IUserMessageModel {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string | undefined {
        return this.id;
    }
    set _id(value: string | undefined) {
        this.id = value as string;
    }

    @Column({ type: 'varchar', length: 255, nullable: true })
    firstName?: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    lastName?: string;

    @Column({ type: 'varchar', length: 320, nullable: true })
    email?: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    phoneNumber?: string;

    @Column({ type: 'text', nullable: true })
    summary?: string;

    @Column({ type: 'mediumtext', nullable: true })
    message?: string;

    @Column({ type: 'json', nullable: true })
    fileUrls?: IFileMetaDto[];

    @Column({ type: 'varchar', length: 255, nullable: true })
    type?: string;

    @Index()
    @Column({ type: 'datetime', precision: 3, nullable: true })
    creationDate?: Date;

    @Column({ type: 'varchar', length: 32, nullable: true })
    status?: UserMessageStatus;

    @Column({ type: 'mediumtext', nullable: true })
    reply?: string;

    @Column({ type: 'text', nullable: true })
    relatedUrl?: string;

    @Column({ type: 'varchar', length: 32, nullable: true })
    localeCode?: string;

    @Column({ type: 'varchar', length: 64, nullable: true })
    ipAddress?: string;
}
