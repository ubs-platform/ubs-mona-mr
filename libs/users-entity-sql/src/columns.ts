import { ColumnOptions, PrimaryGeneratedColumn } from 'typeorm';

/** Identifiers and secrets: compared exactly, without case or accent folding. */
export const EXACT: ColumnOptions = {
    type: 'varchar',
    length: 255,
    charset: 'utf8mb4',
    collation: 'utf8mb4_bin',
};

/** Id of another record. */
export const REFERENCE: ColumnOptions = { ...EXACT, length: 36 };

export const TEXT: ColumnOptions = {
    type: 'varchar',
    length: 255,
    nullable: true,
};

export const DATE: ColumnOptions = { type: 'datetime', precision: 3 };

/** A list that is never null, like arrays in Mongo. */
export const STRINGS: ColumnOptions = {
    type: 'json',
    transformer: {
        to: (value?: string[] | null) => value ?? [],
        from: (value?: string[] | null) => value ?? [],
    },
};

export abstract class GeneratedIdEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string {
        return this.id;
    }
    set _id(value: string) {
        this.id = value;
    }
}
