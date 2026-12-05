import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CSCD_REPOSITORY, type ICscdRepository } from '@ubs-platform/cscd-repository';
import {
    CountryDTO,
    LocalityDTO,
    LocalityInfoRequest,
    LocalityInfoResponse,
    SubdivisionDTO,
} from '@ubs-platform/cscd-common';
import { CscdMapper } from '../mapper/cscd.mapper';

import Axios from 'axios';

interface CscdSourceCity {
    id: number;
    name: string;
}

interface CscdSourceState {
    name: string;
    iso2?: string;
    cities?: CscdSourceCity[];
}

interface CscdSourceCountry {
    name: string;
    iso2?: string;
    tld?: string;
    states?: CscdSourceState[];
}


@Injectable()
export class CscdWebserviceService {
    readonly COUNTRIES_SUBDIVISIONS = ['US', 'CA', "AU", "DE", "BR", "IN", "MX", "RU", "CH", "AR", "BE", "CL", "ES", "IT", "JP", "NL", "PL", "SE"];
    constructor(
        @Inject(CSCD_REPOSITORY) private readonly cscd: ICscdRepository,
    ) { }

    async getCountries(): Promise<CountryDTO[]> {
        const countries = await this.cscd.listCountries();
        return countries.map(CscdMapper.countryToDto);
    }

    async getSubdivisions(countryCode: string): Promise<SubdivisionDTO[]> {
        const country = await this.cscd.findCountry(countryCode);
        if (!country) {
            throw new NotFoundException(`Country '${countryCode}' was not found`);
        }

        const subdivisions = await this.cscd.listSubdivisions(countryCode);
        return subdivisions.map(CscdMapper.subdivisionToDto);
    }

    async getLocalities(countryCode: string, subdivisionCode: string): Promise<LocalityDTO[]> {
        const localities = await this.cscd.listLocalities(countryCode, subdivisionCode);
        return localities.map(CscdMapper.localityToDto);
    }

    async getCountryDetails(localityInfoRequest: LocalityInfoRequest): Promise<LocalityInfoResponse> {
        const { countryCode, subdivisionCode, localityCode } = localityInfoRequest;
        return await Promise.all([
            this.cscd.findCountry(countryCode),
            this.cscd.findSubdivision(countryCode, subdivisionCode),
            this.cscd.findLocality(countryCode, subdivisionCode, localityCode),
        ]).then(([country, subdivision, locality]) => {
            if (!country) {
                throw new NotFoundException(`Country '${countryCode}' was not found`);
            }
            if (!subdivision) {
                throw new NotFoundException(`Subdivision '${subdivisionCode}' was not found in country '${countryCode}'`);
            }
            if (!locality) {
                throw new NotFoundException(`Locality '${localityCode}' was not found in subdivision '${subdivisionCode}' of country '${countryCode}'`);
            }

            return {
                country: CscdMapper.countryToDto(country),
                subdivision: CscdMapper.subdivisionToDto(subdivision),
                locality: CscdMapper.localityToDto(locality),
            };
        });
    }

    /**
     * Imports the country > subdivision > locality hierarchy from
     * dr5hn/countries-states-cities-database, linked by natural codes
     * (countryCode/subdivisionCode) instead of ObjectId references so the
     * three collections can be bulk-inserted independently.
     */
    async initializeData(): Promise<void> {
        const reinit = process.env.CSCD_REINIT === 'true';
        if (!reinit && (await this.cscd.countCountries()) > 0) {
            // Data already exists, so skip the import
            return;
        }

        if (reinit) {
            // Awaited: clearing in the background could delete the fresh import.
            await this.cscd.deleteAll();
        }
        const { data } = await Axios.get<CscdSourceCountry[]>(
            'https://raw.githubusercontent.com/dr5hn/countries-states-cities-database/master/json/countries%2Bstates%2Bcities.json',
        );

        const countryDocs = data.map((country) => ({
            name: country.iso2 == 'TR' ? 'Türkiye' : country.name,
            code: country.iso2,
            localeCode: country.tld?.replace(/^\./, ''),
            hasSubdivisions: this.COUNTRIES_SUBDIVISIONS.includes(country.iso2 || ''),
        }));
        await this.cscd.insertCountries(countryDocs);

        const subdivisionDocs = data.flatMap((country) =>
            (country.states ?? []).map((state) => ({
                name: state.name,
                code: state.iso2,
                countryCode: country.iso2,
            })),
        );
        await this.cscd.insertSubdivisions(subdivisionDocs);

        const localityDocs = data.flatMap((country) =>
            (country.states ?? []).flatMap((state) =>
                (state.cities ?? []).map((city) => ({
                    name: city.name,
                    code: city.name, // source dataset city id is not unique across subdivisions, so use name as code
                    countryCode: country.iso2,
                    subdivisionCode: state.iso2,
                })),
            ),
        );
        if (localityDocs.length > 0) {
            await this.cscd.insertLocalities(localityDocs);
        }
    }

    onModuleInit(): void {
        this.initializeData().catch((err) => {
            console.error('Failed to initialize CSCD data:', err);
        });
    }
}
