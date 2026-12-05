import { Model } from 'mongoose';
import type { IUserMessageRepository } from '@ubs-platform/feedback-repository';
import { UserMessage } from './user-message.model';
import { MongoUserMessageRepository } from './user-message.repository.mongo';

describe('MongoUserMessageRepository', () => {
    let repo: IUserMessageRepository;
    const doc = {
        reply: undefined as string | undefined,
        status: 'WAITING',
        save: jest.fn().mockResolvedValue(undefined),
    };
    const model = {
        findById: jest.fn((id: string) => ({
            exec: () => Promise.resolve(id === 'exists' ? doc : null),
        })),
    };

    beforeEach(() => {
        repo = new MongoUserMessageRepository(
            model as unknown as Model<UserMessage>,
        );
    });

    it('builds the same filter the service used to build', async () => {
        expect(
            await repo.searchQuery({
                _id: 'x',
                firstName: 'Ali',
                summary: 'sum',
                type: 'BUG',
                status: 'WAITING',
                creationDateGte: '2026-01-01T00:00:00.000Z',
                creationDateLte: '2026-02-01T00:00:00.000Z',
            }),
        ).toEqual({
            _id: 'x',
            firstName: { $regex: '.*Ali.*' },
            summary: { $regex: '.*sum.*' },
            type: 'BUG',
            status: 'WAITING',
            creationDate: {
                $gte: new Date('2026-01-01T00:00:00.000Z'),
                $lte: new Date('2026-02-01T00:00:00.000Z'),
            },
        });
        expect(
            await repo.searchQuery({ creationDateLte: '2026-02-01' }),
        ).toEqual({
            creationDate: { $lte: new Date('2026-02-01') },
        });
        expect(await repo.searchQuery(undefined)).toEqual({});
    });

    it('resolves an existing message and saves it', async () => {
        const out = await repo.resolve('exists', 'thanks');
        expect(out).toBe(doc);
        expect(doc.reply).toBe('thanks');
        expect(doc.status).toBe('RESOLVED');
        expect(doc.save).toHaveBeenCalled();
    });

    it('returns null for a missing message', async () => {
        expect(await repo.resolve('missing', 'x')).toBeNull();
    });
});
