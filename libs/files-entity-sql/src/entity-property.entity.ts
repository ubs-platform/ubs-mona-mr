import type { IEntityPropertyModel } from '@ubs-platform/files-repository';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('ubs_file_entity_property')
export class EntityPropertyEntity implements IEntityPropertyModel {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string {
        return this.id;
    }
    set _id(value: string) {
        this.id = value;
    }

    @Index()
    @Column({
        type: 'varchar',
        length: 255,
        nullable: true,
        charset: 'utf8mb4',
        collation: 'utf8mb4_bin',
    })
    category!: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    serviceTcpHost!: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    serviceTcpPort!: string;
}
