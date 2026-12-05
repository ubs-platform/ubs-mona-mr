import { Injectable } from '@nestjs/common';
import {
    CanManuplateComment,
    CommentAddDTO,
    CommentDTO,
} from '@ubs-platform/social-common';
import type {
    ISocialCommentMetaModel,
    ISocialCommentModel,
} from '@ubs-platform/social-repository';
import { UserAuthBackendDTO } from '@ubs-platform/users-common';
import { lastValueFrom } from 'rxjs';
import { CommentAbilityCheckService } from '../service/comment-ability-check.service';
import { isModerator } from '../consts/role-consts';

@Injectable()
export class CommentMapper {
    /**
     *
     */
    constructor(private commentAbilityService: CommentAbilityCheckService) {}

    async toDto(
        comment: ISocialCommentModel,
        commentMeta: ISocialCommentMetaModel,
        currentUser?: UserAuthBackendDTO,
    ) {
        const moderator = isModerator(currentUser);
        return {
            byFullName: comment.byFullName,
            byUserId: comment.byUserId,
            childEntityId: comment.childEntityId,
            childEntityName: comment.childEntityName,
            mainEntityId: comment.mainEntityId,
            mainEntityName: comment.mainEntityName,
            entityGroup: comment.entityGroup,
            editCount: comment.editCount,
            lastEditDate: comment.lastEditDate,
            creationDate: comment.creationDate,
            textContent: comment.textContent,
            childOfCommentId: comment.childOfCommentId,
            isChild: comment.isChild,
            childCommentsCount: comment.childCommentsCount,
            _id: comment._id,
            votesLength: comment.votesLength,
            //TODO: 

            userDownVoted:
                currentUser != null &&
                comment.downvoteUserIds?.includes(currentUser.id),
            userUpVoted:
                currentUser != null &&
                comment.upvoteUserIds?.includes(currentUser.id),
            // flag ve shadow durumu yazara da gösterilmez, sadece moderatöre
            ...(moderator
                ? {
                      flags: comment.flags ?? [],
                      moderationStatus: comment.moderationStatus ?? 'VISIBLE',
                      shadowExpiresAt: comment.shadowExpiresAt,
                  }
                : {}),
            userBanned: commentMeta.commentingDisabledUserIds.includes(
                comment.byUserId + '',
            ),
        } as CommentDTO;
    }

    moveToEntity(
        commentModel: ISocialCommentModel,
        commentDto: CommentAddDTO,
    ) {
        commentModel.textContent = commentDto.textContent;
        commentModel.mainEntityName = commentDto.mainEntityName;
        commentModel.mainEntityId = commentDto.mainEntityId;
        commentModel.childEntityName =
            commentDto.childEntityName || commentDto.mainEntityName;
        commentModel.childEntityId =
            commentDto.childEntityId || commentDto.mainEntityId;
        commentModel.entityGroup = commentDto.entityGroup;
        commentModel.childOfCommentId = commentDto.childOfCommentId || '';
        commentModel.isChild = commentDto.childOfCommentId?.trim()
            ? true
            : false;
    }
}
