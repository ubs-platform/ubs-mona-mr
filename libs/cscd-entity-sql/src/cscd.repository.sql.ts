import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type {
    ICountryModel,
    ICscdRepository,
    ILocalityModel,
    ISubdivisionModel,
} from '@ubs-platform/cscd-repository';
import { Equal, InsertQueryBuilder, ObjectLiteral, Repository } from 'typeorm';
import {
    CountryEntity,
    LocalityEntity,
    SubdivisionEntity,
} from './cscd.entities';

/** Rows per INSERT; there are about 180.000 localities. */
const INSERT_CHUNK = 2000;

/** TypeORM ignores undefined conditions; a missing code must match nothing. */
const code = (value: unknown) => Equal(String(value));

@Injectable()
export class SqlCscdRepository implements ICscdRepository {
    constructor(
        @InjectRepository(CountryEntity)
        private readonly countries: Repository<CountryEntity>,
        @InjectRepository(SubdivisionEntity)
        private readonly subdivisions: Repository<SubdivisionEntity>,
        @InjectRepository(LocalityEntity)
        private readonly localities: Repository<LocalityEntity>,
    ) {}

    async listCountries() {
        return this.countries.find({ order: { name: 'ASC' } });
    }

    async findCountry(countryCode: string) {
        return this.countries.findOneBy({ code: code(countryCode) });
    }

    async countCountries() {
        return this.countries.count();
    }

    async listSubdivisions(countryCode: string) {
        return this.subdivisions.find({
            where: { countryCode: code(countryCode) },
            order: { name: 'ASC' },
        });
    }

    async findSubdivision(countryCode: string, subdivisionCode: string) {
        return this.subdivisions.findOneBy({
            countryCode: code(countryCode),
            code: code(subdivisionCode),
        });
    }

    async listLocalities(countryCode: string, subdivisionCode: string) {
        return this.localities.find({
            where: {
                countryCode: code(countryCode),
                subdivisionCode: code(subdivisionCode),
            },
            order: { name: 'ASC' },
        });
    }

    async findLocality(
        countryCode: string,
        subdivisionCode: string,
        localityCode: string,
    ) {
        return this.localities.findOneBy({
            countryCode: code(countryCode),
            subdivisionCode: code(subdivisionCode),
            code: code(localityCode),
        });
    }

    async insertCountries(items: Omit<ICountryModel, '_id'>[]) {
        await this.insert(this.countries, items);
    }

    async insertSubdivisions(items: Omit<ISubdivisionModel, '_id'>[]) {
        await this.insert(this.subdivisions, items);
    }

    async insertLocalities(items: Omit<ILocalityModel, '_id'>[]) {
        await this.insert(this.localities, items);
    }

    async deleteAll() {
        await this.countries.clear();
        await this.subdivisions.clear();
        await this.localities.clear();
    }

    private async insert<T extends ObjectLiteral>(
        repository: Repository<T>,
        items: object[],
    ) {
        for (let i = 0; i < items.length; i += INSERT_CHUNK) {
            await repository
                .createQueryBuilder()
                .insert()
                .values(
                    items.slice(i, i + INSERT_CHUNK) as Parameters<
                        InsertQueryBuilder<T>['values']
                    >[0],
                )
                .updateEntity(false)
                .execute();
        }
    }
}
