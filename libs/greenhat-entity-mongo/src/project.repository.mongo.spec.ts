import { Model } from 'mongoose';
import { DocProject } from './entities';
import { MongoDocProjectRepository } from './project.repository.mongo';

describe('MongoDocProjectRepository.searchQuery', () => {
    const repo = new MongoDocProjectRepository(
        {} as unknown as Model<DocProject>,
    );

    it('hides deactivated projects by default', async () => {
        expect(await repo.searchQuery({})).toEqual({ deactivated: false });
    });

    it('supports deactivated filters and case-insensitive title search', async () => {
        expect(
            await repo.searchQuery({
                deactivated: 'ALL',
                titleContains: 'doc',
            }),
        ).toEqual({ title: { $regex: '.*doc.*', $options: 'i' } });
        expect(
            await repo.searchQuery({ deactivated: 'ONLY_DEACTIVATED' }),
        ).toEqual({
            deactivated: true,
        });
    });

    it('restricts to the given ids, matching nothing when empty', async () => {
        expect(await repo.searchQuery({ _id: 'x' }, ['a', 'b'])).toEqual({
            _id: { $in: ['a', 'b'] },
            deactivated: false,
        });
        expect(await repo.searchQuery({}, [])).toEqual({
            _id: { $in: ['000000000000000000000000'] },
            deactivated: false,
        });
    });
});
