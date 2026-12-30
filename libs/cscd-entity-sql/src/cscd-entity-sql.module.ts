import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CSCD_REPOSITORY } from '@ubs-platform/cscd-repository';
import {
    CountryEntity,
    LocalityEntity,
    SubdivisionEntity,
} from './cscd.entities';
import { SqlCscdRepository } from './cscd.repository.sql';

/** See `FeedbackEntitySqlModule` for why this is not a static module. */
@Module({})
export class CscdEntitySqlModule {
    static register(): DynamicModule {
        return {
            module: CscdEntitySqlModule,
            imports: [
                TypeOrmModule.forFeature([
                    CountryEntity,
                    SubdivisionEntity,
                    LocalityEntity,
                ]),
            ],
            providers: [
                { provide: CSCD_REPOSITORY, useClass: SqlCscdRepository },
            ],
            exports: [CSCD_REPOSITORY],
        };
    }
}
