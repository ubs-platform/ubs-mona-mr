import type { IRepositoryWrap } from '@ubs-platform/crud-base';
import type { GreenhatProjectSearchDTO } from '@ubs-platform/greenhat-common';
import { GreenhatId, IDocProjectModel } from './models';

export const DOC_PROJECT_REPOSITORY = 'GREENHAT_DOC_PROJECT_REPOSITORY';

export interface IDocProjectRepository extends IRepositoryWrap<
    IDocProjectModel,
    string,
    unknown
> {
    newModel(): IDocProjectModel;

    /**
     * Translates a search DTO into this repository's native filter.
     * When `restrictToIds` is given, only those projects can match (an empty
     * list matches nothing).
     */
    searchQuery(
        s?: Partial<GreenhatProjectSearchDTO>,
        restrictToIds?: string[],
    ): Promise<unknown>;

    findActive(id: GreenhatId | string): Promise<IDocProjectModel | null>;

    /** Marks the project deactivated; null if it does not exist. */
    softDelete(
        id: string,
        updatedBy?: string,
    ): Promise<IDocProjectModel | null>;
}
