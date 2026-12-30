import type { IFileRepository } from '@ubs-platform/files-repository';
import {
    FileModel,
    FileSchema,
    MongoFileRepository,
} from '@ubs-platform/files-entity-mongo';
import {
    FileChunkEntity,
    FileEntity,
    FileScaledImageEntity,
    SqlFileRepository,
} from '@ubs-platform/files-entity-sql';
import { CacheManagerService } from '@ubs-platform/cache-manager';
import { randomBytes } from 'crypto';
import { createConnection } from 'mongoose';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { FileService } from './file.service';

interface TestDatabase {
    repository: IFileRepository;
    /** Stored content pieces; undefined when the database has none. */
    chunks: () => Promise<number | undefined>;
    clear: () => Promise<unknown>;
    close: () => Promise<unknown>;
}

async function openSql(url: string): Promise<TestDatabase> {
    const source = await new DataSource({
        type: 'mariadb', // the protocol of the URL wins
        url,
        entities: [FileEntity, FileScaledImageEntity, FileChunkEntity],
        synchronize: true,
        timezone: 'Z',
    }).initialize();
    // The tables must not be altered again at every start.
    const pending = await source.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((q) => q.query)).toEqual([]);
    const files = source.getRepository(FileEntity);
    return {
        repository: new SqlFileRepository(files),
        chunks: () => source.getRepository(FileChunkEntity).count(),
        clear: () => files.createQueryBuilder().delete().execute(),
        close: () => source.destroy(),
    };
}

async function openMongo(url: string): Promise<TestDatabase> {
    const connection = await createConnection(url).asPromise();
    const model = connection.model(FileModel.name, FileSchema);
    await model.init();
    return {
        repository: new MongoFileRepository(model as any),
        chunks: async () => undefined,
        clear: () => model.deleteMany({}),
        close: () => connection.close(),
    };
}

/**
 * Real, disposable databases; see user-message.persistence.spec.ts of the
 * feedback service. The files of the given database are deleted.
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

describe.each(databases)('files in %s', (dbName, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    const sqlOnly = dbName === 'Mongo' ? it.skip : it;
    /** Inside Jest, and only there, mongoose returns Binary instead of Buffer. */
    const readsBytes = sqlOnly;
    let db: TestDatabase;
    let service: FileService;

    beforeAll(async () => {
        db = await open(url);
    });
    beforeEach(async () => {
        await db.clear();
        service = newService();
    });
    // Their timers would keep the process running.
    afterEach(() => caches.splice(0).forEach((cache) => cache.clear()));
    afterAll(() => db?.close());

    const caches: CacheManagerService[] = [];
    /** A new service has an empty cache, like another process. */
    const newService = () => {
        caches.push(new CacheManagerService());
        return new FileService(db.repository, caches[caches.length - 1]);
    };
    const upload = (name: string, content: Buffer, extra: object = {}) =>
        service.uploadFile(
            {
                category: 'TEST',
                name,
                fileBytesBuff: content,
                mimeType: 'application/pdf',
                size: content.length,
                volatile: false,
                durationMiliseconds: 0,
                needAuthorizationAtView: false,
                ...extra,
            } as any,
            'start',
        );
    const find = (name: string) =>
        db.repository.findByCategoryAndName('TEST', name);
    const until = async (condition: () => Promise<boolean>) => {
        for (let i = 0; i < 100 && !(await condition()); i++) {
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
    };

    readsBytes('stores a file and reads the same bytes', async () => {
        const content = randomBytes(5000);
        expect(
            await upload('a', content, { needAuthorizationAtView: true }),
        ).toBe(0);
        const read = await service.findByName('TEST', 'a');
        expect(Buffer.compare(read!.file, content)).toBe(0);
        expect(read).toMatchObject({
            mimetype: 'application/pdf',
            needAuthorizationAtView: true,
        });
        expect(read!.id).toBeTruthy();
        expect(await service.findByName('TEST', 'A')).toBeNull();
        expect(await service.findByName('OTHER', 'a')).toBeNull();
    });

    // More than Mongo's 16 MB documents and MariaDB's default packets.
    sqlOnly(
        'stores a 30 MB file with the default server settings',
        async () => {
            const content = randomBytes(30_000_000);
            await upload('big', content);
            const read = await find('big');
            expect(Buffer.compare(read!.file, content)).toBe(0);
        },
    );

    readsBytes('stores an empty file', async () => {
        await upload('empty', Buffer.alloc(0));
        expect((await find('empty'))!.file).toHaveLength(0);
    });

    readsBytes(
        'replaces the content and its scaled images on a new upload',
        async () => {
            const image = (width: number, background: string) =>
                sharp({
                    create: { width, height: 50, channels: 3, background },
                })
                    .webp()
                    .toBuffer();
            const webp = { mimeType: 'image/webp' };
            await upload('img', await image(400, 'red'), webp);

            const scaled = (await service.findByName('TEST', 'img', 160))!.file;
            expect((await sharp(scaled).metadata()).width).toBe(150);
            await service.findByName('TEST', 'img', 900);
            await until(async () => !!(await find('img'))!.scaledImages.length);

            // Read back from the database instead of being created again.
            const again = (await newService().findByName('TEST', 'img', 160))!
                .file;
            expect(Buffer.compare(again, scaled)).toBe(0);

            const replacement = await image(300, 'blue');
            await upload('img', replacement, webp);
            const model = (await find('img'))!;
            expect(Buffer.compare(model.file, replacement)).toBe(0);
            expect(model.scaledImages).toHaveLength(0);
            if ((await db.chunks()) !== undefined)
                expect(await db.chunks()).toBe(1);
        },
    );

    it('does not bring a deleted file back with a late save', async () => {
        await upload('cv', randomBytes(10));
        const loaded = (await find('cv'))!;
        expect(await service.removeByCategoryAndName('TEST', 'cv')).toBe(true);
        expect(await service.removeByCategoryAndName('TEST', 'cv')).toBe(false);

        loaded.lastFetch = new Date();
        await expect(db.repository.save(loaded)).rejects.toThrow();
        expect(await find('cv')).toBeNull();
        if ((await db.chunks()) !== undefined)
            expect(await db.chunks()).toBe(0);
    });

    it('does not undo a newer upload with a late save', async () => {
        await upload('a', Buffer.from('old'));
        const loaded = (await find('a'))!;
        await upload('a', Buffer.from('new'), {
            needAuthorizationAtView: true,
        });

        loaded.lastFetch = new Date('2030-01-01T00:00:00.000Z');
        await db.repository.save(loaded);
        const model = (await find('a'))!;
        expect(model.file.toString()).toBe('new');
        expect(model.needAuthorizationAtView).toBe(true);
        expect(model.lastFetch).toEqual(new Date('2030-01-01T00:00:00.000Z'));
    });

    sqlOnly('drops scaled images made from replaced content', async () => {
        await upload('a', Buffer.from('old'));
        const loaded = (await find('a'))!;
        await upload('a', Buffer.from('new'));
        loaded.scaledImages.push({
            width: 150,
            file: Buffer.from('x'),
            useSame: false,
        });
        await db.repository.save(loaded);
        expect((await find('a'))!.scaledImages).toEqual([]);
    });

    it('changes the volatility without touching the protection', async () => {
        await upload('a', randomBytes(10), { needAuthorizationAtView: true });
        await service.updateVolatilities([
            {
                category: 'TEST',
                name: 'a',
                volatile: true,
                durationMiliseconds: 1000,
            } as any,
        ]);
        expect(await find('a')).toMatchObject({
            volatile: true,
            needAuthorizationAtView: true,
        });
    });

    it('deletes only volatile files that have expired', async () => {
        await upload('expired', randomBytes(10), {
            volatile: true,
            durationMiliseconds: -1000,
        });
        await upload('valid', randomBytes(10), {
            volatile: true,
            durationMiliseconds: 60_000,
        });
        await upload('kept', randomBytes(10), {
            volatile: false,
            durationMiliseconds: -1000,
        });
        expect(await db.repository.deleteExpiredVolatile(new Date())).toBe(1);
        expect(await find('expired')).toBeNull();
        expect(await find('valid')).not.toBeNull();
        expect(await find('kept')).not.toBeNull();
    });

    it('deletes by name', async () => {
        await upload('a', randomBytes(10));
        await upload('b', randomBytes(10));
        await service.removeByName('a');
        expect(await find('a')).toBeNull();
        expect(await find('b')).not.toBeNull();
    });
});
