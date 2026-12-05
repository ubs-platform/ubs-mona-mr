import { ICountryModel, ILocalityModel, ISubdivisionModel } from './cscd.models';

export const CSCD_REPOSITORY = 'CSCD_REPOSITORY';

/**
 * The country > subdivision > locality reference data. The levels are linked
 * by natural codes, not ids, so each level can be bulk-inserted on its own.
 * Lists are sorted by name.
 */
export interface ICscdRepository {
    listCountries(): Promise<ICountryModel[]>;
    findCountry(code: string): Promise<ICountryModel | null>;
    countCountries(): Promise<number>;

    listSubdivisions(countryCode: string): Promise<ISubdivisionModel[]>;
    findSubdivision(countryCode: string, code: string): Promise<ISubdivisionModel | null>;

    listLocalities(countryCode: string, subdivisionCode: string): Promise<ILocalityModel[]>;
    findLocality(
        countryCode: string,
        subdivisionCode: string,
        code: string,
    ): Promise<ILocalityModel | null>;

    insertCountries(items: Omit<ICountryModel, '_id'>[]): Promise<void>;
    insertSubdivisions(items: Omit<ISubdivisionModel, '_id'>[]): Promise<void>;
    insertLocalities(items: Omit<ILocalityModel, '_id'>[]): Promise<void>;
    /** Deletes every level. */
    deleteAll(): Promise<void>;
}
