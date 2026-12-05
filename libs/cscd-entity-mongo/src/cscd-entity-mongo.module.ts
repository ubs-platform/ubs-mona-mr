import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Locality, Subdivision, Country, CountrySchema, LocalitySchema, SubdivisionSchema } from './country.schema';
import { CSCD_REPOSITORY } from '@ubs-platform/cscd-repository';
import { MongoCscdRepository } from './cscd.repository.mongo';

@Module({
  providers: [{ provide: CSCD_REPOSITORY, useClass: MongoCscdRepository }],
  exports: [CSCD_REPOSITORY],
  imports: [
    MongooseModule.forFeature([
      { name: Country.name, schema: CountrySchema },
      { name: Subdivision.name, schema: SubdivisionSchema },
      { name: Locality.name, schema: LocalitySchema },
    ]),]
})
export class CscdEntityMongoModule { }
