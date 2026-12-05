// Jest bu repoda @nestjs/* ESM paketlerini yükleyemiyor; framework bağımlılıklarını sahteliyoruz.
jest.mock('@nestjs/common', () => ({ Injectable: () => () => undefined }));
jest.mock('@nestjs/mongoose', () => ({
    InjectModel: () => () => undefined,
    Prop: () => () => undefined,
    Schema: () => () => undefined,
    SchemaFactory: { createForClass: () => ({ index: () => undefined }) },
}));

import { MongoCommentFilterPatternRepository } from './comment-filter-pattern.repository.mongo';

const item: any = {
    pattern: 'abc',
    type: 'STRING',
    flag: 'f',
    action: 'FLAG_ONLY',
    obfuscationResistant: false,
    enabled: true,
};

function setup(insertFails = false) {
    const model: any = {
        insertMany: jest.fn().mockImplementation(async () => {
            if (insertFails) throw new Error('db down');
        }),
        deleteMany: jest.fn().mockResolvedValue({ deletedCount: 3 }),
        updateMany: jest.fn().mockResolvedValue({}),
    };
    return { repo: new MongoCommentFilterPatternRepository(model), model };
}

describe('MongoCommentFilterPatternRepository.replaceAll', () => {
    it('inserts the new batch, then removes everything else', async () => {
        const { repo, model } = setup();
        expect(await repo.replaceAll([item, item])).toBe(3);

        const inserted = model.insertMany.mock.calls[0][0];
        const batch = inserted[0].importBatchId;
        expect(batch).toBeTruthy();
        expect(inserted[1].importBatchId).toBe(batch);
        expect(model.deleteMany).toHaveBeenCalledWith({
            importBatchId: { $ne: batch },
        });
        expect(model.updateMany).toHaveBeenCalledWith(
            { importBatchId: batch },
            { $unset: { importBatchId: 1 } },
        );
        // silme eklemeden sonra
        expect(model.insertMany.mock.invocationCallOrder[0]).toBeLessThan(
            model.deleteMany.mock.invocationCallOrder[0],
        );
    });

    it('rolls back only the new batch when insert fails, keeping old patterns', async () => {
        const { repo, model } = setup(true);
        await expect(repo.replaceAll([item])).rejects.toThrow('db down');
        expect(model.deleteMany).toHaveBeenCalledTimes(1);
        const filter = model.deleteMany.mock.calls[0][0];
        expect(typeof filter.importBatchId).toBe('string');
        expect(model.updateMany).not.toHaveBeenCalled();
    });
});
