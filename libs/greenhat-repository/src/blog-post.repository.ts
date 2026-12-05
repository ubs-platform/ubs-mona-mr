import { GreenhatPage, IDocBlogPostModel } from './models';

export const DOC_BLOG_POST_REPOSITORY = 'GREENHAT_DOC_BLOG_POST_REPOSITORY';

export interface IDocBlogPostRepository {
    newModel(): IDocBlogPostModel;

    /** Active post by id; null when missing or the id is malformed. */
    findActiveById(id: string): Promise<IDocBlogPostModel | null>;

    /** Active post with this slug, other than `excludeId`. */
    findActiveBySlug(
        slug: string,
        excludeId?: string,
    ): Promise<IDocBlogPostModel | null>;

    findPublishedBySlug(slug: string): Promise<IDocBlogPostModel | null>;

    /** Active posts, optionally by status, most recently updated first. */
    listActive(
        status: IDocBlogPostModel['status'] | undefined,
        page: number,
        size: number,
    ): Promise<GreenhatPage<IDocBlogPostModel>>;

    /** Published active posts, newest publish first. */
    listPublished(
        page: number,
        size: number,
    ): Promise<GreenhatPage<IDocBlogPostModel>>;

    /**
     * Saves a model obtained from this repository.
     * @throws UniqueConstraintError when the slug is already taken.
     */
    save(model: IDocBlogPostModel): Promise<IDocBlogPostModel>;
}
