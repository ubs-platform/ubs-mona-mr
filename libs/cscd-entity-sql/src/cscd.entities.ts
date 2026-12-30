import type {
    ICountryModel,
    ILocalityModel,
    ISubdivisionModel,
} from '@ubs-platform/cscd-repository';
import {
    Column,
    ColumnOptions,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm';

/** Codes are compared exactly. */
const CODE: ColumnOptions = {
    type: 'varchar',
    length: 16,
    nullable: true,
    charset: 'utf8mb4',
    collation: 'utf8mb4_bin',
};

/** Lists are sorted by name, so "Çankırı" must come next to C, not after Z. */
const NAME: ColumnOptions = {
    type: 'varchar',
    length: 255,
    nullable: true,
    charset: 'utf8mb4',
    collation: 'utf8mb4_unicode_ci',
};

abstract class CscdEntity {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    get _id(): string {
        return this.id;
    }
    set _id(value: string) {
        this.id = value;
    }

    @Column(NAME)
    name?: string;
}

@Entity('ubs_country')
export class CountryEntity extends CscdEntity implements ICountryModel {
    @Index()
    @Column(CODE)
    code?: string;

    @Column({ type: 'varchar', length: 16, nullable: true })
    localeCode?: string;

    @Column({ type: 'boolean', nullable: true })
    hasSubdivisions?: boolean;
}

@Entity('ubs_subdivision')
@Index(['countryCode', 'code'])
export class SubdivisionEntity extends CscdEntity implements ISubdivisionModel {
    @Column(CODE)
    code?: string;

    @Column(CODE)
    countryCode?: string;

    @Column({ type: 'boolean', nullable: true })
    hasSubdivisions?: boolean;
}

/** The source has localities with the same name in one subdivision. */
@Entity('ubs_locality')
@Index(['countryCode', 'subdivisionCode', 'code'])
export class LocalityEntity extends CscdEntity implements ILocalityModel {
    /** The import uses the name as code. */
    @Column({ ...CODE, length: 255 })
    code?: string;

    @Column(CODE)
    countryCode?: string;

    @Column(CODE)
    subdivisionCode?: string;
}
