import type { IUserMessageRepository } from '@ubs-platform/feedback-repository';
import {
    MongoUserMessageRepository,
    UserMessage,
    UserMessageSchema,
} from '@ubs-platform/feedback-entity-mongo';
import {
    SqlUserMessageRepository,
    UserMessageEntity,
} from '@ubs-platform/feedback-entity-sql';
import { createConnection } from 'mongoose';
import { DataSource } from 'typeorm';
import { EmailService } from './email.service';
import { UserMessageService } from './user-message.service';

/**
 * Runs the same expectations against real, disposable databases. Each one is
 * skipped unless its URL is set, for example:
 *   UBS_TEST_MARIADB_URL=mariadb://root@localhost:33306/ubs_test
 *   UBS_TEST_MYSQL_URL=mysql://root@localhost:33307/ubs_test
 *   UBS_TEST_MONGO_URL=mongodb://localhost:37017/ubs_test
 * The feedback data of the given database is deleted.
 */
const databases: [
    string,
    string | undefined,
    (url: string) => Promise<{
        repository: IUserMessageRepository;
        clear: () => Promise<unknown>;
        close: () => Promise<unknown>;
    }>,
][] = [
    [
        'MariaDB',
        process.env.UBS_TEST_MARIADB_URL,
        async (url) => {
            const source = await new DataSource({
                type: 'mariadb',
                url,
                entities: [UserMessageEntity],
                synchronize: true,
                timezone: 'Z',
            }).initialize();
            const entities = source.getRepository(UserMessageEntity);
            return {
                repository: new SqlUserMessageRepository(entities),
                clear: () => entities.clear(),
                close: () => source.destroy(),
            };
        },
    ],
    [
        'MySQL',
        process.env.UBS_TEST_MYSQL_URL,
        async (url) => {
            const source = await new DataSource({
                type: 'mysql',
                url,
                entities: [UserMessageEntity],
                synchronize: true,
                timezone: 'Z',
            }).initialize();
            const entities = source.getRepository(UserMessageEntity);
            return {
                repository: new SqlUserMessageRepository(entities),
                clear: () => entities.clear(),
                close: () => source.destroy(),
            };
        },
    ],
    [
        'Mongo',
        process.env.UBS_TEST_MONGO_URL,
        async (url) => {
            const connection = await createConnection(url).asPromise();
            const model = connection.model(UserMessage.name, UserMessageSchema);
            return {
                repository: new MongoUserMessageRepository(model as any),
                clear: () => model.deleteMany({}),
                close: () => connection.close(),
            };
        },
    ],
];

describe.each(databases)('user messages in %s', (_name, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    let db: Awaited<ReturnType<typeof open>>;
    let service: UserMessageService;
    const email = {
        sentUserMessage: jest.fn(),
        sentUserMessageResolvedMail: jest.fn(),
    };
    const input = (summary: string) => ({
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        email: 'ayse@example.com',
        message: 'Merhaba 👋',
        type: 'BUG',
        summary,
        fileUrls: [{ url: '/api/file/1', title: '/api/file/1' }],
    });

    beforeAll(async () => {
        db = await open(url);
        service = new UserMessageService(
            db.repository,
            email as unknown as EmailService,
        );
    });
    beforeEach(() => db.clear());
    afterAll(() => db?.close());

    it('creates a message with a generated id and reads it back', async () => {
        const created = await service.create(input('a'));
        expect(created._id).toBeTruthy();

        const read = await service.fetchOne(String(created._id));
        expect(String(read._id)).toBe(String(created._id));
        expect(read).toMatchObject({ ...input('a'), status: 'WAITING' });
        expect(read.creationDate).toEqual(created.creationDate);
    });

    it('edits the same record', async () => {
        const { _id } = await service.create(input('a'));
        await service.edit({ ...input('changed'), _id });
        const all = await service.fetchAll();
        expect(all.map((m) => m.summary)).toEqual(['changed']);
        expect(String(all[0]._id)).toBe(String(_id));
    });

    it('never overwrites a message when a new one reuses its id', async () => {
        const { _id } = await service.create(input('original'));
        await service
            .create({ ...input('attack'), _id: String(_id) })
            .catch(() => undefined);
        expect((await service.fetchOne(String(_id))).summary).toBe('original');
    });

    it('does not touch another record when an edit has no id', async () => {
        await service.create(input('original'));
        await expect(service.edit(input('attack'))).rejects.toThrow();
        expect((await service.fetchAll())[0].summary).toBe('original');
    });

    it('resolves a message; null for a missing one', async () => {
        const { _id } = await service.create(input('a'));
        const out = await service.resolve(String(_id), 'Teşekkürler');
        expect(out).toMatchObject({ status: 'RESOLVED', reply: 'Teşekkürler' });
        expect((await service.fetchOne(String(_id))).status).toBe('RESOLVED');
        expect(
            await db.repository.resolve('000000000000000000000000', 'x'),
        ).toBeNull();
    });

    it('removes only the given message', async () => {
        const { _id } = await service.create(input('a'));
        await service.create(input('b'));
        await service.remove(String(_id));
        expect((await service.fetchAll()).map((m) => m.summary)).toEqual(['b']);
    });

    it('filters by text, status and date', async () => {
        const { _id } = await service.create(input('login broken'));
        await service.create(input('payment'));
        await service.resolve(String(_id), 'ok');

        const found = async (s: object) =>
            (await service.fetchAll(s)).map((m) => m.summary);
        expect(await found({ summary: 'gin br' })).toEqual(['login broken']);
        expect(await found({ status: 'WAITING' })).toEqual(['payment']);
        expect(await found({ _id: String(_id) })).toEqual(['login broken']);
        expect(await found({ creationDateLte: '2020-01-01' })).toEqual([]);
        expect(await found({ creationDateGte: '2020-01-01' })).toHaveLength(2);
    });

    it('sorts and pages, ignoring unknown sort fields', async () => {
        for (const s of ['b', 'c', 'a']) await service.create(input(s));

        const page = (page: number, sortBy = 'summary') =>
            service.searchPagination({
                page,
                size: 2,
                sortBy,
                sortRotation: -1,
            } as any);
        const first = await page(0);
        const last = await page(1);
        expect(first.content.map((m) => m.summary)).toEqual(['c', 'b']);
        expect(last.content.map((m) => m.summary)).toEqual(['a']);
        expect(first).toMatchObject({
            maxItemLength: 3,
            maxPagesIndex: 1,
            firstPage: true,
            lastPage: false,
        });
        expect(last).toMatchObject({ firstPage: false, lastPage: true });
        expect((await page(0, 'noSuchField')).content).toHaveLength(2);
        expect((await page(0, '_id')).content).toHaveLength(2);
    });
});

if (process.env.UBS_TEST_MARIADB_URL) {
    it('treats LIKE wildcards literally in MariaDB', async () => {
        const db = await databases[0][2](process.env.UBS_TEST_MARIADB_URL!);
        try {
            await db.clear();
            for (const summary of [
                '100% done',
                '100 done',
                'a_b',
                'axb',
                'c\\d',
            ]) {
                await db.repository.saveModel(
                    Object.assign(db.repository.newModel(), { summary }),
                );
            }
            const found = async (summary: string) =>
                (
                    await db.repository.find(
                        await db.repository.searchQuery({ summary }),
                    )
                ).map((m) => m.summary);
            expect(await found('0%')).toEqual(['100% done']);
            expect(await found('a_b')).toEqual(['a_b']);
            expect(await found('c\\')).toEqual(['c\\d']);
        } finally {
            await db.close();
        }
    });
}
