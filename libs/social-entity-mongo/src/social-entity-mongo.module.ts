import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY,
  SOCIAL_COMMENT_META_REPOSITORY,
  SOCIAL_COMMENT_REPOSITORY,
  SOCIAL_RESTRICTION_REPOSITORY,
} from '@ubs-platform/social-repository';
import { SocialComment, SocialCommentSchema } from './comment';
import { Reaction, ReactionSchema } from './reaction';
import { SocialCommentMeta, SocialCommentMetaSchema } from './comment-meta';
import { ApplicationSocialRestriction, ApplicationSocialRestrictionSchema } from './application-social-restriction';
import { CommentFilterPattern, CommentFilterPatternSchema } from './comment-filter-pattern';
import { MongoSocialCommentRepository } from './comment.repository.mongo';
import { MongoSocialCommentMetaRepository } from './comment-meta.repository.mongo';
import { MongoCommentFilterPatternRepository } from './comment-filter-pattern.repository.mongo';
import { MongoApplicationSocialRestrictionRepository } from './application-social-restriction.repository.mongo';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SocialComment.name, schema: SocialCommentSchema },
      { name: Reaction.name, schema: ReactionSchema },
      { name: SocialCommentMeta.name, schema: SocialCommentMetaSchema },
      { name: CommentFilterPattern.name, schema: CommentFilterPatternSchema },
      { name: ApplicationSocialRestriction.name, schema: ApplicationSocialRestrictionSchema },
    ]),
  ],
  providers: [
    { provide: SOCIAL_COMMENT_REPOSITORY, useClass: MongoSocialCommentRepository },
    { provide: SOCIAL_COMMENT_META_REPOSITORY, useClass: MongoSocialCommentMetaRepository },
    { provide: SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY, useClass: MongoCommentFilterPatternRepository },
    { provide: SOCIAL_RESTRICTION_REPOSITORY, useClass: MongoApplicationSocialRestrictionRepository },
  ],
  exports: [
    SOCIAL_COMMENT_REPOSITORY,
    SOCIAL_COMMENT_META_REPOSITORY,
    SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY,
    SOCIAL_RESTRICTION_REPOSITORY,
  ],
})
export class SocialEntityMongoModule {}
