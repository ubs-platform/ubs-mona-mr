import type { IGlobalVariableModel } from '@ubs-platform/notify-repository';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('ubs_global_variable')
export class GlobalVariableEntity implements IGlobalVariableModel {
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
        unique: true,
        charset: 'utf8mb4',
        collation: 'utf8mb4_bin',
    })
    name!: string;

    /** A `{ [language]: value }` map, see {@link IGlobalVariableModel}. */
    @Column({ type: 'json' })
    values!: IGlobalVariableModel['values'];
}
