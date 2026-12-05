import { Model } from 'mongoose';
import { UniqueConstraintError } from '@ubs-platform/greenhat-repository';
import { DocBlogPost } from './entities';
import { MongoDocBlogPostRepository } from './blog-post.repository.mongo';

describe('MongoDocBlogPostRepository', () => {
    const findOne = jest.fn(() => ({ exec: async () => null }));
    const repo = new MongoDocBlogPostRepository({
        findOne,
    } as unknown as Model<DocBlogPost>);

    it('maps duplicate-key errors to UniqueConstraintError', async () => {
        const dup = Object.assign(new Error('E11000'), { code: 11000 });
        const doc: any = { save: jest.fn().mockRejectedValue(dup) };
        await expect(repo.save(doc)).rejects.toBeInstanceOf(
            UniqueConstraintError,
        );
    });

    it('rethrows other save errors unchanged', async () => {
        const err = new Error('boom');
        const doc: any = { save: jest.fn().mockRejectedValue(err) };
        await expect(repo.save(doc)).rejects.toBe(err);
    });

    it('returns null for a malformed id without querying', async () => {
        expect(await repo.findActiveById('not-an-id')).toBeNull();
        expect(findOne).not.toHaveBeenCalled();
    });
});
