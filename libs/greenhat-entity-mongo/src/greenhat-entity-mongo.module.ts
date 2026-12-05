import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
    DOC_ARTICLE_REPOSITORY,
    DOC_BLOG_POST_REPOSITORY,
    DOC_PROJECT_REPOSITORY,
} from '@ubs-platform/greenhat-repository';
import {
    DocArticle,
    DocArticleSchema,
    DocBlogPost,
    DocBlogPostSchema,
    DocProject,
    DocProjectSchema,
} from './entities';
import { MongoDocProjectRepository } from './project.repository.mongo';
import { MongoDocArticleRepository } from './article.repository.mongo';
import { MongoDocBlogPostRepository } from './blog-post.repository.mongo';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: DocProject.name, schema: DocProjectSchema },
            { name: DocArticle.name, schema: DocArticleSchema },
            { name: DocBlogPost.name, schema: DocBlogPostSchema },
        ]),
    ],
    providers: [
        {
            provide: DOC_PROJECT_REPOSITORY,
            useClass: MongoDocProjectRepository,
        },
        {
            provide: DOC_ARTICLE_REPOSITORY,
            useClass: MongoDocArticleRepository,
        },
        {
            provide: DOC_BLOG_POST_REPOSITORY,
            useClass: MongoDocBlogPostRepository,
        },
    ],
    exports: [
        DOC_PROJECT_REPOSITORY,
        DOC_ARTICLE_REPOSITORY,
        DOC_BLOG_POST_REPOSITORY,
    ],
})
export class GreenhatEntityMongoModule {}
