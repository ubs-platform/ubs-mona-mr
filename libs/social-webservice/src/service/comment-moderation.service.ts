import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { SearchRequest } from '@ubs-platform/crud-base-common';
import {
    CommentDTO,
    CommentFlagEditDTO,
    CommentModerationSearchDTO,
} from '@ubs-platform/social-common';
import { SOCIAL_COMMENT_REPOSITORY } from '@ubs-platform/social-repository';
import type {
    CommentModerationCriteria,
    ISocialCommentRepository,
} from '@ubs-platform/social-repository';
import { UserAuthBackendDTO } from '@ubs-platform/users-common';
import { CommentMapper } from '../mapper/comment.mapper';
import { CommentMetaService } from './comment-meta.service';

/** Moderatör/admin işlemleri: flag yönetimi, shadow yorumları saklama/serbest bırakma. */
@Injectable()
export class CommentModerationService {
    constructor(
        @Inject(SOCIAL_COMMENT_REPOSITORY)
        private comments: ISocialCommentRepository,
        private commentMapper: CommentMapper,
        private commentMetaService: CommentMetaService,
    ) {}

    async editFlags(id: string, edit: CommentFlagEditDTO) {
        const comment = await this.mustFind(id);
        const flags = new Set(comment.flags ?? []);
        (edit.add ?? []).map((f) => f.trim()).filter(Boolean).forEach((f) => flags.add(f));
        (edit.remove ?? []).forEach((f) => flags.delete(f.trim()));
        comment.flags = [...flags];
        await this.comments.save(comment);
    }

    /** Shadow yorumu otomatik silinmekten çıkarır (örn. aimoderator için veri olarak saklamak). */
    async keepShadow(id: string) {
        const comment = await this.mustFind(id);
        comment.shadowExpiresAt = undefined;
        await this.comments.save(comment);
    }

    /** Yanlış pozitif: yorumu herkese görünür yapar. Sayaçlar bu noktada güncellenir. */
    async releaseShadow(id: string) {
        const comment = await this.mustFind(id);
        if (comment.moderationStatus !== 'SHADOW') return;
        comment.moderationStatus = 'VISIBLE';
        comment.shadowExpiresAt = undefined;
        const alreadyCounted = !!comment.shadowCounted;
        comment.shadowCounted = undefined;
        await this.comments.save(comment);
        if (alreadyCounted) return;

        const meta = await this.commentMetaService.findOrCreateNewMeta(comment);
        await this.commentMetaService.increaseExisting(comment as any, meta);
        if (comment.childOfCommentId) {
            await this.comments.incrementChildCount(comment.childOfCommentId);
        }
    }

    async deleteComment(id: string) {
        await this.comments.deleteById(id);
    }

    async search(
        pagination: SearchRequest,
        search: CommentModerationSearchDTO,
        currentUser: UserAuthBackendDTO,
    ) {
        const flags = (search.flags ?? '')
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean);
        const criteria: CommentModerationCriteria = {
            flagsAny: flags,
            moderationStatus: search.moderationStatus || undefined,
            entityGroup: search.entityGroup || undefined,
        };
        // Filtresiz çağrı tüm yorumları döker; en az bir kriter iste.
        if (
            !flags.length &&
            !criteria.moderationStatus &&
            !criteria.entityGroup
        ) {
            criteria.flaggedOrShadow = true;
        }
        const direction = pagination.sortRotation == 'asc' ? 1 : -1;
        const result = await this.comments.searchModeration(criteria, {
            page: pagination.page,
            size: pagination.size,
            direction,
        });
        return result.mapAsync(async (a) => {
            const meta = await this.commentMetaService.findOrCreateNewMeta(a);
            return (await this.commentMapper.toDto(a, meta, currentUser)) as CommentDTO;
        });
    }

    private async mustFind(id: string) {
        const comment = await this.comments.findById(id);
        if (!comment) throw new NotFoundException('comment', id);
        return comment;
    }
}
