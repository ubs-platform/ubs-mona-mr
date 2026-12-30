import type { IFileModel, IScaledImage } from '@ubs-platform/files-repository';
import {
    Column,
    ColumnOptions,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryColumn,
    PrimaryGeneratedColumn,
} from 'typeorm';

/** Names are identifiers and are compared exactly. */
const NAME: ColumnOptions = {
    type: 'varchar',
    length: 255,
    charset: 'utf8mb4',
    collation: 'utf8mb4_bin',
};

@Entity('ubs_file')
@Index(['category', 'name'], { unique: true })
@Index(['volatile', 'expireAt'])
export class FileEntity implements IFileModel {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string {
        return this.id;
    }
    set _id(value: string) {
        this.id = value;
    }

    /** Changes whenever the bytes change; see {@link FileChunkEntity}. */
    @Column({ type: 'varchar', length: 36 })
    contentId!: string;

    @Column(NAME)
    name!: string;

    @Column(NAME)
    category!: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    mimeType!: string;

    @Column({ type: 'int', unsigned: true, nullable: true })
    length!: number;

    @Column({ type: 'datetime', precision: 3 })
    date!: Date;

    @Column({ type: 'datetime', precision: 3 })
    lastFetch!: Date;

    @Column({ type: 'varchar', length: 255, nullable: true })
    userId!: string;

    @Column({ type: 'boolean', default: false })
    volatile!: boolean;

    @Column({ type: 'boolean', default: false })
    needAuthorizationAtView!: boolean;

    @Column({ type: 'datetime', precision: 3 })
    expireAt!: Date;

    // Not columns: SqlFileRepository stores them in the tables below.
    file!: Buffer;
    scaledImages!: IScaledImage[];
}

@Entity('ubs_file_scaled_image')
export class FileScaledImageEntity {
    @PrimaryColumn()
    fileId!: string;

    @ManyToOne(() => FileEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'fileId' })
    fileEntity?: FileEntity;

    @PrimaryColumn({ type: 'int', unsigned: true })
    width!: number;

    /** Null when the original is served for this width. */
    @Column({ type: 'varchar', length: 36, nullable: true })
    contentId!: string | null;
}

/**
 * The bytes of originals and scaled images, in small pieces. A single value
 * would be limited by `max_allowed_packet` of the server (16 MB by default in
 * MariaDB, and the driver sends binary data as hex, twice as long).
 */
@Entity('ubs_file_chunk')
export class FileChunkEntity {
    @PrimaryColumn({ type: 'varchar', length: 36 })
    contentId!: string;

    @PrimaryColumn({ type: 'int', unsigned: true })
    position!: number;

    @Index()
    @Column()
    fileId!: string;

    @ManyToOne(() => FileEntity, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'fileId' })
    fileEntity?: FileEntity;

    @Column({ type: 'mediumblob' })
    data!: Buffer;
}
