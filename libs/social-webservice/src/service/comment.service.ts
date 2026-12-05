import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import { SOCIAL_COMMENT_REPOSITORY } from '@ubs-platform/social-repository';
import type {
    CommentSearchCriteria,
    ISocialCommentRepository,
} from '@ubs-platform/social-repository';

import { Capability, UserAuthBackendDTO } from '@ubs-platform/users-common';
import {
    CommentAddDTO,
    CommentDTO,
    CommentEditDTO,
    CommentSearchDTO,
    ExistCommentAbilityDTO,
} from '@ubs-platform/social-common';
import { EntityOwnershipService } from '@ubs-platform/users-microservice-helper';
import { CommentMapper } from '../mapper/comment.mapper';
import { CommentMetaService } from './comment-meta.service';
import { CommentAbilityCheckService } from './comment-ability-check.service';
import { CommentFilterService } from './comment-filter.service';
import { ApplicationSocialRestrictionService } from './application-social-restriction.service';
import { isModerator } from '../consts/role-consts';
import { FilterDecision } from '../filter/comment-filter.engine';
import { SearchRequest, SearchResult } from '@ubs-platform/crud-base-common';
import { lastValueFrom } from 'rxjs';
import { Optional } from '@ubs-platform/crud-base-common/utils';
@Injectable()
export class CommentService {
    constructor(
        @Inject(SOCIAL_COMMENT_REPOSITORY)
        private comments: ISocialCommentRepository,
        private eoService: EntityOwnershipService,
        private commentMapper: CommentMapper,
        private commentMetaService: CommentMetaService,
        private commentAbilityCheckService: CommentAbilityCheckService,
        private commentFilterService: CommentFilterService,
        private restrictionService: ApplicationSocialRestrictionService,
    ) { }

    /** Shadow yorumlar bu kadar gün sonra Mongo TTL ile silinir (moderatör "sakla" demezse). */
    private shadowRetentionMs() {
        const days = Number(process.env['SOCIAL_SHADOW_RETENTION_DAYS']) || 30;
        return days * 24 * 60 * 60 * 1000;
    }

    /**
     * Filtre kararının yorum akışını kesen kısmı. Dönen değer:
     * - 'DROP': hiçbir şey kaydetme, kullanıcıya başarılı gibi dön
     * - 'SHADOW' veya null: devam et (flag'ler decision'dan alınır)
     * REJECT_ERROR ve BAN_USER hata fırlatır.
     * Yorum metni hiçbir yere loglanmaz.
     */
    private async applyFilterDecision(
        decision: FilterDecision,
        currentUser: UserAuthBackendDTO,
    ): Promise<'DROP' | 'CONTINUE'> {
        if (decision.penaltyPoints > 0) {
            // TODO: user servise ceza puanı olayı gönderilecek (kapsam dışı). Şimdilik sadece işaret.
        }
        switch (decision.action) {
            case 'BAN_USER': {
                const until = new Date(
                    Date.now() + (decision.banDurationHours ?? 0) * 3600_000,
                );
                await this.restrictionService.restrictUser({
                    userId: currentUser.id,
                    restriction: 'COMMENT',
                    until: until.toISOString(),
                    note: 'auto-moderation',
                });
                throw new UnauthorizedException(
                    'commenting-not-allowed',
                    'mona.comments.userCommentBlockReason.disabled',
                );
            }
            case 'REJECT_ERROR':
                throw new BadRequestException('mona.comments.rejected-by-filter');
            case 'DROP':
                return 'DROP';
            default:
                return 'CONTINUE';
        }
    }

    /** DROP'ta kullanıcıya dönen sahte ama geçerli biçimli yorum. DB'ye yazılmaz. */
    private droppedCommentDto(
        commentDto: CommentAddDTO,
        currentUser: UserAuthBackendDTO,
    ): CommentDTO {
        const now = new Date();
        return {
            _id: this.comments.newId(),
            entityGroup: commentDto.entityGroup,
            mainEntityName: commentDto.mainEntityName,
            mainEntityId: commentDto.mainEntityId,
            childEntityName: commentDto.childEntityName || commentDto.mainEntityName,
            childEntityId: commentDto.childEntityId || commentDto.mainEntityId,
            textContent: commentDto.textContent,
            byUserId: currentUser.id,
            byFullName: currentUser.name + ' ' + currentUser.surname,
            creationDate: now,
            lastEditDate: now,
            editCount: 0,
            isChild: !!commentDto.childOfCommentId?.trim(),
            childOfCommentId: commentDto.childOfCommentId || '',
            userDownVoted: false,
            userUpVoted: false,
            votesLength: 0,
            childCommentsCount: 0,
            userBanned: false,
        } as CommentDTO;
    }

    async renameCommenterUserFullname(u: UserAuthBackendDTO) {
        await this.comments.renameAuthor(u.id, u.name + ' ' + u.surname);
    }

    // private fillChildrenWithParentIfEmpty(
    //     ...comments: Array<CommentSearchDTO | CommentDTO>
    // ) {
    //     for (let index = 0; index < comments.length; index++) {
    //         const comment = comments[index];
    //         if (!comment.childEntityId && !comment.childEntityName) {
    //             comment.childEntityId = comment.mainEntityId;
    //             comment.childEntityName = comment.mainEntityName;
    //         }
    //     }
    // }

    public async insertComment(
        commentDto: CommentAddDTO,
        currentUser: UserAuthBackendDTO,
        ip: string,
    ): Promise<CommentDTO> {
        const status =
            await this.commentAbilityCheckService.checkCommentingAbilities(
                commentDto,
                currentUser,
            );
        if (!status.userCanComment) {
            throw new UnauthorizedException(
                'commenting-not-allowed',
                status.userCommentBlockReason,
            );
        }
        const decision = await this.commentFilterService.evaluate(
            commentDto.textContent,
            commentDto.entityGroup,
        );
        if ((await this.applyFilterDecision(decision, currentUser)) == 'DROP') {
            return this.droppedCommentDto(commentDto, currentUser);
        }

        let commentMeta =
            await this.commentMetaService.findOrCreateNewMeta(commentDto);
        const parent = commentDto.childOfCommentId
            ? await this.comments.findById(commentDto.childOfCommentId)
            : null;
        // Shadow yoruma verilen cevap da shadow olur
        const shadow =
            decision.action == 'SHADOW' || parent?.moderationStatus == 'SHADOW';
        // this.fillChildrenWithParentIfEmpty();
        commentDto.childEntityId =
            commentDto.childEntityId || commentDto.mainEntityId;
        commentDto.childEntityName =
            commentDto.childEntityName || commentDto.mainEntityName;
        const commentModel = this.comments.newModel();
        this.commentMapper.moveToEntity(commentModel, commentDto);
        commentModel.byUserId = currentUser.id;
        commentModel.byFullName = currentUser.name + ' ' + currentUser.surname;
        commentModel.votesLength = 0;
        commentModel.ipAddress = ip;
        commentModel.flags = decision.flags;
        if (shadow) {
            commentModel.moderationStatus = 'SHADOW';
            commentModel.shadowExpiresAt = new Date(
                Date.now() + this.shadowRetentionMs(),
            );
        }
        const saved = await this.comments.save(commentModel);
        // Shadow yorum sayaçlara yansımaz; moderatör serbest bırakırsa o zaman artar
        if (!shadow) {
            if (parent) {
                parent.childCommentsCount = !parent.childCommentsCount
                    ? 1
                    : parent.childCommentsCount + 1;
                await this.comments.save(parent);
            }
        }
        if (!shadow) {
            await this.commentMetaService.increaseExisting(commentDto, commentMeta);
        }

        return this.commentMapper.toDto(saved, commentMeta, currentUser);
    }

    async searchComments(
        pagination: SearchRequest,
        currentUser: Optional<UserAuthBackendDTO>,
        ...commentsSearchs: CommentSearchDTO[]
    ): Promise<SearchResult<CommentDTO>> {
        // console.debug('searchComments called with', { pagination, commentsSearchs });

        const direction = pagination.sortRotation == 'asc' ? 1 : -1;
        const sortBy =
            pagination.sortBy == 'creationDate' ? 'creationDate' : 'votesLength';

        // this.fillChildrenWithParentIfEmpty(...comments);
        const criteria = await this.commentSearchCriteria(
            commentsSearchs,
            currentUser?.id,
            currentUser,
        );

        if (criteria.length > 0) {
            return (
                await this.comments.search(criteria, sortBy, {
                    page: pagination.page,
                    size: pagination.size,
                    direction,
                })
            ).mapAsync(async (a) => {
                const meta =
                    await this.commentMetaService.findOrCreateNewMeta(a);
                return await this.commentMapper.toDto(a, meta, currentUser ?? undefined);
            });
        } else {
            return {
                content: [],
                firstPage: true,
                lastPage: true,
                maxItemLength: 0,
                maxPagesIndex: 0,
                page: 0,
                size: 0,
            };
        }
        // mongodb aggregeration or conditions
    }

    private async commentSearchCriteria(
        commentsSearch: CommentSearchDTO[],
        userId?: string,
        currentUser?: Optional<UserAuthBackendDTO>,
    ): Promise<CommentSearchCriteria[]> {
        const criteria: CommentSearchCriteria[] = [];
        const moderator = isModerator(currentUser);

        for (let index = 0; index < commentsSearch.length; index++) {
            const commentSearch = commentsSearch[index];
            const flagList = moderator
                ? (commentSearch.flags ?? '')
                    .split(',')
                    .map((f) => f.trim())
                    .filter(Boolean)
                : [];
            const current: CommentSearchCriteria = {
                // Shadow yorumlar sadece yazarına ve moderatöre görünür
                ...(moderator ? {} : { shadowVisibility: { authorId: userId } }),
                ...(flagList.length ? { flagsAny: flagList } : {}),
                ...(moderator &&
                (commentSearch.moderationStatus == 'SHADOW' ||
                    commentSearch.moderationStatus == 'VISIBLE')
                    ? { moderationStatus: commentSearch.moderationStatus }
                    : {}),
                mainEntityName: commentSearch.mainEntityName,
                mainEntityId: commentSearch.mainEntityId,
                entityGroup: commentSearch.entityGroup,
                textContains: commentSearch.contentTextIn,
                childEntityId: commentSearch.childEntityId,
                childEntityName: commentSearch.childEntityName,
                // TODO: Eğer özellikle belirtilirse child yorumları da getirelim ama default olarak getirme. Kitap sahibi yorumlara bakarken childler gözden kaçıyor...
                childOfCommentId: commentSearch.childOfCommentId,
            };

            if (userId && commentSearch.mainEntityIdByOwner) {
                const entities = await lastValueFrom(
                    this.eoService.searchOwnershipUser({
                        entityGroup: commentSearch.entityGroup,
                        entityName: commentSearch.mainEntityName!,
                        userId,
                        requestedCapabilities: [[Capability.OWNER], [Capability.EDIT], [Capability.VIEW]],
                    }),
                );
                entities.forEach((a) => {
                    criteria.push({ ...current, mainEntityId: a.entityId });
                });
            } else {
                criteria.push(current);
            }
        }
        return criteria;
    }

    async deleteComment(commentId: string, currentUser: UserAuthBackendDTO) {
        const commentWillBeDeleted =
            await this.comments.findById(commentId);
        if (commentWillBeDeleted) {
            var { allow } =
                await this.commentAbilityCheckService.checkCanDelete(
                    commentWillBeDeleted,
                    currentUser,
                );

            if (allow) {
                await this.comments.deleteById(commentWillBeDeleted._id);
            } else {
                throw new UnauthorizedException();
            }
        }
    }

    async editComment(
        id: string,
        newCommetn: CommentEditDTO,
        currentUser: UserAuthBackendDTO,
    ): Promise<CommentDTO> {
        const comment = await this.comments.findById(id);
        if (!comment) {
            throw new NotFoundException('comment', id);
        } else {
            var { allow } = await this.commentAbilityCheckService.checkCanEdit(
                comment,
                currentUser,
            );

            if (allow) {
                const decision = await this.commentFilterService.evaluate(
                    newCommetn.textContent,
                    comment.entityGroup,
                );
                if (
                    (await this.applyFilterDecision(decision, currentUser)) ==
                    'DROP'
                ) {
                    // düzenleme sessizce uygulanmaz, eski hali döner
                    const meta =
                        await this.commentMetaService.findOrCreateNewMeta(comment);
                    return this.commentMapper.toDto(comment, meta, currentUser);
                }
                if (decision.flags.length) {
                    comment.flags = [
                        ...new Set([...(comment.flags ?? []), ...decision.flags]),
                    ];
                }
                if (
                    decision.action == 'SHADOW' &&
                    comment.moderationStatus != 'SHADOW'
                ) {
                    // Zaten yayındaki yorum sayaçlara girmişti; shadow'a çekmek sayaçları bozmasın diye
                    // sadece görünürlüğü kapatıyoruz. Moderatör serbest bırakırsa sayaç tekrar artmaz.
                    comment.moderationStatus = 'SHADOW';
                    comment.shadowCounted = true;
                    comment.shadowExpiresAt = new Date(
                        Date.now() + this.shadowRetentionMs(),
                    );
                }
                comment.textContent = newCommetn.textContent;
                comment.editCount = 1 + comment.editCount;
                comment.lastEditDate = new Date();
                // Kaydı beklemeden döner (önceki davranış korunuyor).
                void this.comments.save(comment);
                const meta =
                    await this.commentMetaService.findOrCreateNewMeta(comment);
                return this.commentMapper.toDto(comment, meta, currentUser);
            } else {
                throw new UnauthorizedException();
            }
        }
    }

    async voteComment(
        id: string,
        currentUser: UserAuthBackendDTO,
        u: 'UP' | 'DOWN',
    ): Promise<CommentDTO> {
        const ac = await this.comments.findById(id);
        if (ac) {
            const upvoteIndex = ac.upvoteUserIds.indexOf(currentUser.id);
            const downvoteIndex = ac.downvoteUserIds.indexOf(currentUser.id);
            if (!ac.votesLength || Number.isNaN(ac.votesLength)) {
                ac.votesLength = 0;
            }
            if (upvoteIndex > -1) {
                ac.upvoteUserIds.splice(upvoteIndex, 1);
                ac.votesLength = ac.votesLength - 1;
            }
            if (downvoteIndex > -1) {
                ac.downvoteUserIds.splice(downvoteIndex, 1);
                ac.votesLength = ac.votesLength + 1;
            }
            if (u == 'DOWN' && downvoteIndex == -1) {
                ac.downvoteUserIds.push(currentUser.id);
                ac.votesLength = ac.votesLength - 1;
            } else if (u == 'UP' && upvoteIndex == -1) {
                ac.upvoteUserIds.push(currentUser.id);
                ac.votesLength = ac.votesLength + 1;
            }
            // Kaydı beklemeden döner (önceki davranış korunuyor).
            void this.comments.save(ac);
            const meta = await this.commentMetaService.findOrCreateNewMeta(ac);

            return this.commentMapper.toDto(ac, meta, currentUser);
        } else {
            throw new NotFoundException('comment', id);
        }
    }

    async clearUserCommentsAll(byUserId: string) {
        await this.comments.deleteByUserId(byUserId);
    }

    async checkExistCommentAbilities(
        commentId: string,
        currentUser: any,
    ): Promise<ExistCommentAbilityDTO> {
        const comment = await this.comments.findById(commentId);
        if (comment) {
            const [
                canEdit,
                canRemove,
                userContentAdmin
            ] = await Promise.all([
                this.commentAbilityCheckService.checkCanEdit(comment, currentUser),
                this.commentAbilityCheckService.checkCanDelete(comment, currentUser),
                this.commentAbilityCheckService.isUserOwnerOfRealEntity(comment, currentUser!),
            ]);
            return {
                canEdit: canEdit.allow,
                canRemove: canRemove.allow,
                // userCommentAdmin: userContentAdmin != null,
                userCommentAdmin: userContentAdmin ? true : false,
            } as ExistCommentAbilityDTO;
        } else {
            throw new NotFoundException();
        }
    }
}
