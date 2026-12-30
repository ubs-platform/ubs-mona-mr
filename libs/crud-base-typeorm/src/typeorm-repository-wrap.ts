import type { IRepositoryWrap } from '@ubs-platform/crud-base';
import { RawSearchResult } from '@ubs-platform/crud-base-common';
import type {
    EntityManager,
    FindOptionsOrder,
    FindOptionsWhere,
    Repository,
} from 'typeorm';

type Sort = { [key: string]: 1 | -1 | 'asc' | 'desc' };

/**
 * SQL entities have a generated `id` column and expose it as `_id` through an
 * accessor, because the model interfaces are shared with Mongo.
 */
export interface SqlModel {
    id: string;
}

interface Persisted {
    id: string;
    columns: Record<string, string>;
}

/** TypeORM counterpart of `MongoRepositoryWrap`. */
export class TypeormRepositoryWrap<
    MODEL extends SqlModel,
> implements IRepositoryWrap<MODEL, string, Repository<MODEL>> {
    /** The models that exist in the database, as they were loaded. */
    private readonly persisted = new WeakMap<MODEL, Persisted>();

    constructor(
        protected readonly repository: Repository<MODEL>,
        private readonly options: {
            /** Uuids have no meaningful order, unlike Mongo ids. */
            defaultOrder?: FindOptionsOrder<MODEL>;
        } = {},
    ) {}

    async findById(id: string): Promise<MODEL | null> {
        // TypeORM ignores undefined conditions and would return the first row.
        if (id == null) return null;
        return this.findOne({ id: String(id) });
    }

    async findOne(params: any): Promise<MODEL | null> {
        const found = await this.repository.findOne({
            where: params,
        });
        return found && this.track(found);
    }

    /**
     * Inserts a new model, or writes the columns that were changed since the
     * model was loaded. TypeORM's `save` is not used, because it writes the
     * whole model: it would undo changes made by others in the meantime and
     * bring a deleted row back.
     *
     * The id never comes from the model: services copy it from client input.
     *
     * Pass the `manager` of a transaction to save as a part of it.
     */
    async saveModel(model: MODEL, manager?: EntityManager): Promise<MODEL> {
        const repository =
            manager?.getRepository<MODEL>(this.repository.target) ??
            this.repository;
        const persisted = this.persisted.get(model);
        model.id = persisted?.id as string;
        if (!persisted) {
            await repository.insert(model as any);
            return this.track(model);
        }

        const changes: Record<string, unknown> = {};
        for (const [column, value] of Object.entries(this.snapshot(model))) {
            if (value !== persisted.columns[column]) {
                // TypeORM skips undefined; the column has to be emptied.
                changes[column] = model[column] ?? null;
            }
        }
        if (Object.keys(changes).length) {
            const result = await repository.update(
                persisted.id,
                changes as any,
            );
            if (!result.affected) {
                throw new Error('The record no longer exists');
            }
        }
        return this.track(model);
    }

    async deleteById(id: string): Promise<void> {
        if (id == null) return;
        await this.repository.delete(String(id));
    }

    async search(params: any): Promise<MODEL[]> {
        return this.find(params);
    }

    async findAll(): Promise<MODEL[]> {
        return this.find({});
    }

    async find(params: any): Promise<MODEL[]> {
        const found = await this.repository.find({
            where: params,
            order: this.order(),
        });
        return found.map((model) => this.track(model));
    }

    /**
     * Accepts one filter, wrapped in `$match` as `BaseCrudService` sends it.
     * The first page is zero.
     */
    async modelSearch(
        size: number | string,
        page: number | string,
        sort: Sort,
        ...searchParamsQuery: any[]
    ): Promise<RawSearchResult<MODEL>> {
        if (searchParamsQuery.length > 1) {
            throw new Error('Only one search filter is supported');
        }
        const where: FindOptionsWhere<MODEL> =
            searchParamsQuery[0]?.$match ?? searchParamsQuery[0] ?? {};
        const take = Math.max(parseInt(String(size)) || 10, 1);
        const pageIndex = Math.max(parseInt(String(page)) || 0, 0);

        const [content, total] = await this.repository.findAndCount({
            where,
            order: this.order(sort),
            skip: pageIndex * take,
            take,
        });
        return new RawSearchResult<MODEL>(
            content.map((model) => this.track(model)),
            pageIndex,
            take,
            total,
            Math.ceil(total / take) - 1,
            (pageIndex + 1) * take >= total,
            pageIndex === 0,
        );
    }

    rawRepository(): Repository<MODEL> {
        return this.repository;
    }

    /** Sort fields come from the client; unknown ones are ignored, as in Mongo. */
    protected order(sort?: Sort): FindOptionsOrder<MODEL> {
        const order: Record<string, 'ASC' | 'DESC'> = {};
        for (const [key, direction] of Object.entries(sort ?? {})) {
            const field = key === '_id' ? 'id' : key;
            if (!this.repository.metadata.findColumnWithPropertyName(field))
                continue;
            const ascending = ['1', 'asc'].includes(
                String(direction).toLowerCase(),
            );
            order[field] = ascending ? 'ASC' : 'DESC';
        }
        for (const [key, direction] of Object.entries(
            this.options.defaultOrder ?? {},
        )) {
            order[key] ??= direction as 'ASC' | 'DESC';
        }
        // Keeps rows with equal sort values from moving between pages.
        order.id ??= 'ASC';
        return order as FindOptionsOrder<MODEL>;
    }

    /** Marks the model as stored. Empty columns become undefined, as in Mongo. */
    protected track(model: MODEL): MODEL {
        for (const { propertyName } of this.repository.metadata.columns) {
            if (model[propertyName] === null) {
                (model as Record<string, unknown>)[propertyName] = undefined;
            }
        }
        this.persisted.set(model, {
            id: model.id,
            columns: this.snapshot(model),
        });
        return model;
    }

    /** Marks one column as stored, after it was written in another way. */
    protected trackColumn(model: MODEL, column: keyof MODEL & string) {
        const persisted = this.persisted.get(model);
        if (persisted) {
            persisted.columns[column] = JSON.stringify(model[column] ?? null);
        }
    }

    /** Serialized, so that changes inside arrays and objects are noticed. */
    private snapshot(model: MODEL): Record<string, string> {
        return Object.fromEntries(
            this.repository.metadata.columns
                .filter((column) => !column.isPrimary)
                .map(({ propertyName }) => [
                    propertyName,
                    JSON.stringify(model[propertyName] ?? null),
                ]),
        );
    }
}
