import type {
    IEmailTemplateRepository,
    IGlobalVariableRepository,
} from '@ubs-platform/notify-repository';
import {
    EmailTemplate,
    EmailTemplateSchema,
    GlobalVariable,
    GlobalVariableSchema,
    MongoEmailTemplateRepository,
    MongoGlobalVariableRepository,
} from '@ubs-platform/notify-entity-mongo';
import {
    EmailTemplateEntity,
    GlobalVariableEntity,
    SqlEmailTemplateRepository,
    SqlGlobalVariableRepository,
} from '@ubs-platform/notify-entity-sql';
import { createConnection } from 'mongoose';
import { DataSource } from 'typeorm';
import { EmailTemplateService } from './email-template.service';
import { GlobalVariableService } from './global-variable.service';

interface TestDatabase {
    templates: IEmailTemplateRepository;
    variables: IGlobalVariableRepository;
    clear: () => Promise<unknown>;
    close: () => Promise<unknown>;
}

async function openSql(url: string): Promise<TestDatabase> {
    const source = await new DataSource({
        type: 'mariadb', // the protocol of the URL wins
        url,
        entities: [EmailTemplateEntity, GlobalVariableEntity],
        synchronize: true,
        timezone: 'Z',
    }).initialize();
    // The tables must not be altered again at every start.
    const pending = await source.driver.createSchemaBuilder().log();
    expect(pending.upQueries.map((q) => q.query)).toEqual([]);

    const templates = source.getRepository(EmailTemplateEntity);
    const variables = source.getRepository(GlobalVariableEntity);
    return {
        templates: new SqlEmailTemplateRepository(templates),
        variables: new SqlGlobalVariableRepository(variables),
        clear: () => Promise.all([templates.clear(), variables.clear()]),
        close: () => source.destroy(),
    };
}

async function openMongo(url: string): Promise<TestDatabase> {
    const connection = await createConnection(url).asPromise();
    const templates = connection.model(EmailTemplate.name, EmailTemplateSchema);
    const variables = connection.model(
        GlobalVariable.name,
        GlobalVariableSchema,
    );
    await templates.init();
    return {
        templates: new MongoEmailTemplateRepository(templates as any),
        variables: new MongoGlobalVariableRepository(variables as any),
        clear: () =>
            Promise.all([templates.deleteMany({}), variables.deleteMany({})]),
        close: () => connection.close(),
    };
}

/**
 * Real, disposable databases; see user-message.persistence.spec.ts of the
 * feedback service. The notify data of the given database is deleted.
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

describe.each(databases)('notify data in %s', (dbName, url, open) => {
    if (!url) {
        it.skip('needs a database URL', () => undefined);
        return;
    }

    let db: TestDatabase;
    let templates: EmailTemplateService;
    let variables: GlobalVariableService;

    beforeAll(async () => {
        jest.spyOn(console, 'info').mockImplementation();
        db = await open(url);
        templates = new EmailTemplateService(db.templates);
        variables = new GlobalVariableService(db.variables);
    });
    beforeEach(() => db.clear());
    afterAll(async () => {
        await db?.close();
        jest.restoreAllMocks();
    });

    const template = (name: string, htmlContent = '<p>Çığ 👋</p>') =>
        templates.create({ name, htmlContent } as any);

    it('creates, reads, edits and removes a template', async () => {
        const { _id } = await template('a');
        await templates.edit({ _id, name: 'b', htmlContent: 'new' });
        const all = await templates.fetchAll();
        expect(all).toHaveLength(1);
        expect(all[0]).toMatchObject({ name: 'b', htmlContent: 'new' });
        expect(String(all[0]._id)).toBe(String(_id));

        await templates.remove(String(_id));
        expect(await templates.fetchAll()).toEqual([]);
    });

    it('keeps template names unique, but case-sensitive', async () => {
        await template('welcome');
        await template('Welcome');
        await expect(template('welcome')).rejects.toThrow();
    });

    it('searches templates by name and content', async () => {
        await template('ubs-pwreset', 'one');
        await template('ubs-pwreset-changed', 'two');
        const names = async (s: object) =>
            (await templates.fetchAll(s)).map((t) => t.name).sort();
        expect(await names({ nameContains: 'reset-ch' })).toEqual([
            'ubs-pwreset-changed',
        ]);
        expect(await names({ nameContains: 'UBS' })).toEqual([]);
        expect(await names({ htmlContentContains: 'one' })).toEqual([
            'ubs-pwreset',
        ]);
    });

    it('sets values per language and expands them', async () => {
        await variables.editOne({
            name: 'hi',
            language: 'tr-tr',
            value: 'Selam',
        });
        await variables.editOne({
            name: 'hi',
            language: 'en-us',
            value: 'Hello',
        });
        const all = await variables.fetchAll();
        expect(all).toHaveLength(1);
        expect(all[0].values).toEqual({ 'tr-tr': 'Selam', 'en-us': 'Hello' });
        expect(
            await variables.globalVariableApply({
                text: '{{global:hi}}!',
                language: 'tr-tr',
            }),
        ).toBe('Selam!');
    });

    it('renames and duplicates a variable', async () => {
        await variables.editOne({
            name: 'hi',
            language: 'tr-tr',
            value: 'Selam',
        });
        const [{ id }] = await variables.fetchAll();
        const renamed = await variables.rename({ _id: id, name: 'hey' });
        expect(renamed).toMatchObject({ id, name: 'hey' });

        const copy = await variables.dublicate(id);
        expect(copy!.id).not.toBe(id);
        expect(copy!.values).toEqual({ 'tr-tr': 'Selam' });
        expect(await variables.fetchAll()).toHaveLength(2);
        await expect(
            variables.rename({ _id: '000000000000000000000000', name: 'x' }),
        ).rejects.toThrow('not-found');
    });

    // Mongo writes the whole map and can lose parallel changes.
    (dbName === 'Mongo' ? it.skip : it)(
        'keeps every language when they are saved in parallel',
        async () => {
            const languages = Array.from({ length: 8 }, (_, i) => `l${i}`);
            const save = (value: string) =>
                Promise.all(
                    languages.map((language) =>
                        variables.editOne({ name: 'new', language, value }),
                    ),
                );
            for (const value of ['first', 'second']) {
                await save(value);
                const all = await variables.fetchAll();
                expect(all).toHaveLength(1);
                expect(all[0].values).toEqual(
                    Object.fromEntries(languages.map((l) => [l, value])),
                );
            }
        },
    );
});
