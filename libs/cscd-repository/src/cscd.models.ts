export interface ICountryModel {
    _id?: any;
    name?: string;
    /** ISO 3166-1 alpha-2. */
    code?: string;
    localeCode?: string;
    /** The country has first-level administrative subdivisions. */
    hasSubdivisions?: boolean;
}

export interface ISubdivisionModel {
    _id?: any;
    name?: string;
    /** Unique only within `countryCode`. */
    code?: string;
    countryCode?: string;
    hasSubdivisions?: boolean;
}

export interface ILocalityModel {
    _id?: any;
    name?: string;
    /** Unique only within `countryCode` + `subdivisionCode`. */
    code?: string;
    countryCode?: string;
    subdivisionCode?: string;
}
