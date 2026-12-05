import { Model } from 'mongoose';
import { EmailTemplate } from './email-template.model';
import { MongoEmailTemplateRepository } from './email-template.repository.mongo';

describe('MongoEmailTemplateRepository', () => {
    const repo = new MongoEmailTemplateRepository(
        {} as unknown as Model<EmailTemplate>,
    );

    it('builds like-search filters', async () => {
        expect(
            await repo.searchQuery({
                htmlContentContains: 'x',
                nameContains: 'y',
            }),
        ).toEqual({
            htmlContent: { $regex: '.*x.*' },
            name: { $regex: '.*y.*' },
        });
        expect(await repo.searchQuery(undefined)).toEqual({});
    });
});
