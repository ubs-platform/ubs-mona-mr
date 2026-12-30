import type { IEmailTemplateModel } from '@ubs-platform/notify-repository';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('ubs_email_template')
export class EmailTemplateEntity implements IEmailTemplateModel {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string {
        return this.id;
    }
    set _id(value: string) {
        this.id = value;
    }

    // Binary collation: names are identifiers and are compared exactly.
    @Column({
        type: 'varchar',
        length: 255,
        nullable: true,
        unique: true,
        charset: 'utf8mb4',
        collation: 'utf8mb4_bin',
    })
    name?: string;

    @Column({ type: 'mediumtext', nullable: true })
    htmlContent?: string;
}
