import type { ICommentTotalCacheMapItem } from '@ubs-platform/social-repository';

export class CommentTotalCacheMapItem implements ICommentTotalCacheMapItem {
  childEntityName: string;
  childEntityId: string;
  length: number;
}
