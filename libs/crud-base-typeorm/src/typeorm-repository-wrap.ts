import type { IRepositoryWrap } from '@ubs-platform/crud-base';
import { RawSearchResult } from '@ubs-platform/crud-base-common';
import type { FindOptionsOrder, FindOptionsWhere, Repository } from 'typeorm';

type Sort = { [key: string]: 1 | -1 | 'asc' | 'desc' };

/**
 * SQL entities have a generated `id` column and expose it as `_id` through an
 * accessor, because the model interfaces are shared with Mongo.
 */
export interface SqlModel {
    id: string;
}

/** TypeORM counterpart of `MongoRepositoryWrap`. */
export class TypeormRepositoryWrap<
    MODEL extends SqlModel,
> implements IRepositoryWrap<MODEL, string, Repository<MODEL>> {
    /** Ids of the models that exist in the database, as they were loaded. */
    private readonly persistedIds = new WeakMap<MODEL, string>();

    constructor(
        protected readonly repository: Repository<MODEL>,
        private readonly options: {
            relations?: string[];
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
            relations: this.options.relations,
        });
        return found && this.track(found);
    }

    /**
     * The id never comes from the model: services copy it from client input,
     * and TypeORM's `save` would overwrite the row that has that id.
     */
    async saveModel(model: MODEL): Promise<MODEL> {
        model.id = this.persistedIds.get(model) as string;
        return this.track(await this.repository.save(model));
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
            relations: this.options.relations,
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
            relations: this.options.relations,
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
    private order(sort?: Sort): FindOptionsOrder<MODEL> {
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

    private track(model: MODEL): MODEL {
        this.persistedIds.set(model, model.id);
        return model;
    }
}
