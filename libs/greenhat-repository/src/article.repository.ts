import { GreenhatId, IDocArticleModel } from './models';

export const DOC_ARTICLE_REPOSITORY = 'GREENHAT_DOC_ARTICLE_REPOSITORY';

/** Ids may be stored ids or ids received from a client. */
type Id = GreenhatId | string;

export interface IDocArticleRepository {
    newModel(): IDocArticleModel;

    /** Active article by id, optionally limited to a project. */
    findActive(id: Id, projectId?: Id): Promise<IDocArticleModel | null>;

    /** Active article in the project with this normalized name. */
    findActiveByNameLower(
        projectId: Id,
        nameLower: string,
        excludeId?: Id,
    ): Promise<IDocArticleModel | null>;

    /** Active direct children (roots when `parentId` is null), by name then id. */
    listChildren(
        projectId: Id,
        parentId: Id | null,
    ): Promise<IDocArticleModel[]>;

    countActiveChildren(projectId: Id, rootId: Id): Promise<number>;
    countActiveDescendants(projectId: Id, rootId: Id): Promise<number>;

    /** Deactivates the article and all its active descendants; returns the count. */
    deactivateSubtree(
        projectId: Id,
        rootId: Id,
        updatedBy: string,
    ): Promise<number>;

    /** Saves a model obtained from this repository. */
    save(model: IDocArticleModel): Promise<IDocArticleModel>;
}
