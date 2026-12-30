import type { ICscdRepository } from '@ubs-platform/cscd-repository';
import {
    Country,
    CountrySchema,
    Locality,
    LocalitySchema,
    MongoCscdRepository,
    Subdivision,
    SubdivisionSchema,
} from '@ubs-platform/cscd-entity-mongo';
import {
    CountryEntity,
    LocalityEntity,
    SqlCscdRepository,
    SubdivisionEntity,
} from '@ubs-platform/cscd-entity-sql';
import Axios from 'axios';
import { createConnection } from 'mongoose';
import { DataSource } from 'typeorm';
import { CscdWebserviceService } from './cscd-webservice.service';

interface TestDatabase {
    repository: ICscdRepository;
    close: () => Promise<unknown>;
}

async function openSql(url: string): Promise<TestDatabase> {
    const source = await new DataSource({
        type: 'mariadb', // the protocol of the URL wins
        url,
        entities: [CountryEntity, SubdivisionEntity, LocalityEntity],
        synchronize: true,
        timezone: 'Z',
    }).initialize();
    // The tables must not be altered again at every start.
    const pending = await source.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((q) => q.query)).toEqual([]);
    return {
        repository: new SqlCscdRepository(
            source.getRepository(CountryEntity),
            source.getRepository(SubdivisionEntity),
            source.getRepository(LocalityEntity),
        ),
        close: () => source.destroy(),
    };
}

async function openMongo(url: string): Promise<TestDatabase> {
    const connection = await createConnection(url).asPromise();
    return {
        repository: new MongoCscdRepository(
            connection.model(Country.name, CountrySchema) as any,
            connection.model(Subdivision.name, SubdivisionSchema) as any,
            connection.model(Locality.name, LocalitySchema) as any,
        ),
        close: () => connection.close(),
    };
}

/**
 * Real, disposable databases; see user-message.persistence.spec.ts of the
 * feedback service. The cscd data of the given database is deleted.
 */
const databases: [
    string,
    string | undefined,
    (url: string) => Promise<TestDatabase>,
][] = [
    ['MariaDB', process.env.UBS_TEST_MARIADB_URL, openSql],
    ['MySQL', process.env.UBS_TEST_MYSQL_URL, openSql],
    ['Mongo', process.env.UBS_TEST_MONGO_URL, openMongo],
];

const source = [
    { name: 'Zambia', iso2: 'ZM', tld: '.zm', states: [] },
    {
        name: 'Turkey',
        iso2: 'TR',
        tld: '.tr',
        states: [
            {
                name: 'İstanbul',
                iso2: '34',
                cities: [{ name: 'Şile' }, { name: 'Kadıköy' }],
            },
            { name: 'Ankara', iso2: '06', cities: [{ name: 'Çankaya' }] },
        ],
    },
    // Same subdivision code as in TR.
    {
        name: 'Spain',
        iso2: 'ES',
        tld: '.es',
        states: [{ name: 'Other', iso2: '34' }],
    },
];

describe.each(databases)('cscd data in %s', (_name, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    let db: TestDatabase;
    let service: CscdWebserviceService;
    let download: jest.SpyInstance;
    const cache = { invalidateRegex: jest.fn() };
    const names = (list: { name?: string }[]) => list.map((a) => a.name);

    beforeAll(async () => {
        db = await open(url);
        service = new CscdWebserviceService(db.repository, cache as any);
    });
    beforeEach(async () => {
        await db.repository.deleteAll();
        download = jest.spyOn(Axios, 'get').mockResolvedValue({ data: source });
    });
    afterEach(() => {
        delete process.env.CSCD_REINIT;
        jest.restoreAllMocks();
    });
    afterAll(() => db?.close());

    it('imports the hierarchy and lists it by name', async () => {
        await service.initializeData();
        const countries = await service.getCountries();
        expect(names(countries)).toEqual(['Spain', 'Türkiye', 'Zambia']);
        expect(countries[1]).toMatchObject({
            code: 'TR',
            localeCode: 'tr',
            hasSubdivisions: false,
        });
        expect(countries[0].hasSubdivisions).toBe(true);
        expect(countries[0]._id).toBeTruthy();
        expect(names(await service.getSubdivisions('TR'))).toEqual([
            'Ankara',
            'İstanbul',
        ]);
        expect(names(await service.getLocalities('TR', '34'))).toEqual([
            'Kadıköy',
            'Şile',
        ]);
        expect(await service.getLocalities('ES', '34')).toEqual([]);
        expect(cache.invalidateRegex).toHaveBeenCalled();
    });

    it('returns the details of one locality only for exact codes', async () => {
        await service.initializeData();
        const details = (countryCode: any, localityCode: any) =>
            service.getCountryDetails({
                countryCode,
                subdivisionCode: '34',
                localityCode,
            });
        expect((await details('TR', 'Kadıköy')).subdivision.name).toBe(
            'İstanbul',
        );
        await expect(details('tr', 'Kadıköy')).rejects.toThrow('not found');
        await expect(details(undefined, 'Kadıköy')).rejects.toThrow(
            'not found',
        );
        await expect(details('TR', undefined)).rejects.toThrow('not found');
        await expect(service.getSubdivisions('XX')).rejects.toThrow(
            'not found',
        );
    });

    it('does not import again once it is complete', async () => {
        await service.initializeData();
        await service.initializeData();
        expect(download).toHaveBeenCalledTimes(1);
    });

    it('starts over after an interrupted import', async () => {
        const interrupted = jest
            .spyOn(db.repository, 'insertLocalities')
            .mockRejectedValueOnce(new Error('stopped'));
        await expect(service.initializeData()).rejects.toThrow('stopped');
        interrupted.mockRestore();

        await service.initializeData();
        expect(await service.getSubdivisions('TR')).toHaveLength(2);
        expect(await service.getLocalities('TR', '34')).toHaveLength(2);
    });

    it('keeps the old data when a new download fails', async () => {
        await service.initializeData();
        process.env.CSCD_REINIT = 'true';
        download.mockRejectedValue(new Error('offline'));
        await expect(service.initializeData()).rejects.toThrow('offline');
        expect(await service.getCountries()).toHaveLength(3);
    });
});
