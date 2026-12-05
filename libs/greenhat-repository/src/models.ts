/**
 * Opaque entity id. Implementations may use a native id type (such as a
 * Mongo ObjectId); callers only stringify ids or pass them back unchanged.
 */
export type GreenhatId = { toString(): string };

/** Locale-keyed values; implementations may return a Map or a plain record. */
export type LocaleMap<T> = Map<string, T> | Record<string, T>;

export interface IDocProjectModel {
    _id: GreenhatId;
    slug: string;
    title: string;
    description: string;
    visibility: 'private' | 'public';
    createdBy: string;
    updatedBy?: string;
    deactivated: boolean;
}

export interface IDocLocalizedContent {
    type: 'text';
    content: string;
    updatedBy?: string;
    updatedAt?: Date;
}

export interface IDocArticleModel {
    _id: GreenhatId;
    projectId: GreenhatId;
    parentId: GreenhatId | null;
    path: string;
    slug: string;
    name: string;
    nameLower: string;
    titlesByLocale: LocaleMap<string>;
    contentsByLocale: LocaleMap<IDocLocalizedContent>;
    /** Parent chain: [rootId, ..., directParentId]. */
    ancestors: GreenhatId[];
    createdBy: string;
    updatedBy?: string;
    deactivated: boolean;
}

export interface IBlogLocalizedContent {
    markdown: string;
    updatedBy?: string;
    updatedAt?: Date;
}

export interface IDocBlogPostModel {
    _id: GreenhatId;
    slug: string;
    status: 'draft' | 'published';
    publishedAt?: Date;
    defaultLocale: string;
    titlesByLocale: LocaleMap<string>;
    contentsByLocale: LocaleMap<IBlogLocalizedContent>;
    createdBy: string;
    updatedBy?: string;
    deactivated: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface GreenhatPage<T> {
    items: T[];
    total: number;
}
