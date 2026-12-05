import { Model } from 'mongoose';
import { GlobalVariable } from './global-variable.model';
import { MongoGlobalVariableRepository } from './global-variable.repository.mongo';

function fakeModel(existing: any[]) {
    const M: any = function (this: any, init?: any) {
        Object.assign(this, init);
        this.markModified = jest.fn();
        this.save = jest.fn(async () => this);
    };
    M.findOne = ({ name }: { name: string }) => ({
        exec: async () => existing.find((e) => e.name === name) ?? null,
    });
    return M as Model<GlobalVariable>;
}

describe('MongoGlobalVariableRepository', () => {
    it('creates a variable when setting a value of an unknown name', async () => {
        const repo = new MongoGlobalVariableRepository(fakeModel([]));
        const saved: any = await repo.setValue('brand', 'tr-tr', 'Lotus');
        expect(saved.name).toBe('brand');
        expect(saved.values).toEqual({ 'tr-tr': 'Lotus' });
        expect(saved.markModified).toHaveBeenCalledWith('values');
    });

    it('updates one language of an existing variable', async () => {
        const doc: any = {
            name: 'hello',
            values: { 'en-us': 'hello' },
            markModified: jest.fn(),
            save: jest.fn(async () => doc),
        };
        const repo = new MongoGlobalVariableRepository(fakeModel([doc]));
        await repo.setValue('hello', 'tr-tr', 'merhaba');
        expect(doc.values).toEqual({ 'en-us': 'hello', 'tr-tr': 'merhaba' });
        expect(doc.save).toHaveBeenCalled();
    });
});
