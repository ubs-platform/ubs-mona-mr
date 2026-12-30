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

/**
 * Id of the row that owns this one, for joins. It has the collation of the
 * generated id: MySQL cannot use the index when they differ.
 */
export const OWNER_ID: ColumnOptions = { type: 'varchar', length: 36 };

export const TEXT: ColumnOptions = {
    type: 'varchar',
    length: 255,
    nullable: true,
};

export const DATE: ColumnOptions = { type: 'datetime', precision: 3 };

/** A list that is never null, like arrays in Mongo. */
export const LIST: ColumnOptions = {
    type: 'json',
    transformer: {
        to: (value?: unknown[] | null) => value ?? [],
        from: (value?: unknown[] | null) => value ?? [],
    },
};
export const STRINGS = LIST;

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
