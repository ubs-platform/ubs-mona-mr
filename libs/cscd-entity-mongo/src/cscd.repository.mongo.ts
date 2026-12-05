import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type {
    ICountryModel,
    ICscdRepository,
    ILocalityModel,
    ISubdivisionModel,
} from '@ubs-platform/cscd-repository';
import { Country, Locality, Subdivision } from './country.schema';

@Injectable()
export class MongoCscdRepository implements ICscdRepository {
    constructor(
        @InjectModel(Country.name) private readonly countries: Model<Country>,
        @InjectModel(Subdivision.name) private readonly subdivisions: Model<Subdivision>,
        @InjectModel(Locality.name) private readonly localities: Model<Locality>,
    ) {}

    async listCountries() {
        return this.countries.find().sort({ name: 1 }).exec();
    }

    async findCountry(code: string) {
        return this.countries.findOne({ code }).exec();
    }

    async countCountries() {
        return this.countries.countDocuments().exec();
    }

    async listSubdivisions(countryCode: string) {
        return this.subdivisions.find({ countryCode }).sort({ name: 1 }).exec();
    }

    async findSubdivision(countryCode: string, code: string) {
        return this.subdivisions.findOne({ countryCode, code }).exec();
    }

    async listLocalities(countryCode: string, subdivisionCode: string) {
        return this.localities.find({ countryCode, subdivisionCode }).sort({ name: 1 }).exec();
    }

    async findLocality(countryCode: string, subdivisionCode: string, code: string) {
        return this.localities.findOne({ countryCode, subdivisionCode, code }).exec();
    }

    async insertCountries(items: Omit<ICountryModel, '_id'>[]) {
        await this.countries.insertMany(items);
    }

    async insertSubdivisions(items: Omit<ISubdivisionModel, '_id'>[]) {
        await this.subdivisions.insertMany(items);
    }

    async insertLocalities(items: Omit<ILocalityModel, '_id'>[]) {
        await this.localities.insertMany(items);
    }

    async deleteAll() {
        await Promise.all([
            this.countries.deleteMany({}).exec(),
            this.subdivisions.deleteMany({}).exec(),
            this.localities.deleteMany({}).exec(),
        ]);
    }
}
