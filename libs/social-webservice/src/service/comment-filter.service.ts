import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    CommentFilterPatternAddDTO,
    CommentFilterPatternDTO,
    CommentFilterPatternImportResultDTO,
} from '@ubs-platform/social-common';
import { SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY } from '@ubs-platform/social-repository';
import type {
    ICommentFilterPatternFields,
    ICommentFilterPatternRepository,
} from '@ubs-platform/social-repository';
import {
    CompiledPattern,
    FilterDecision,
    compilePattern,
    evaluatePatterns,
    NON_STORING_ACTIONS,
    validateImport,
    validatePatternSource,
} from '../filter/comment-filter.engine';

const CACHE_TTL_MS = 60_000;

/**
 * Pattern CRUD + cache'li değerlendirme.
 * Yorum metni bu serviste hiçbir yere yazılmaz ve loglanmaz.
 */
@Injectable()
export class CommentFilterService {
    private cache: { at: number; compiled: CompiledPattern[] } | null = null;

    constructor(
        @Inject(SOCIAL_COMMENT_FILTER_PATTERN_REPOSITORY)
        private patterns: ICommentFilterPatternRepository,
    ) {}

    async evaluate(text: string, entityGroup?: string): Promise<FilterDecision> {
        return evaluatePatterns(await this.compiled(), text, entityGroup);
    }

    private async compiled(): Promise<CompiledPattern[]> {
        const now = Date.now();
        if (this.cache && now - this.cache.at < CACHE_TTL_MS) {
            return this.cache.compiled;
        }
        const docs = await this.patterns.findEnabled();
        const compiled: CompiledPattern[] = [];
        for (const d of docs) {
            try {
                compiled.push(compilePattern(d as any));
            } catch {
                // bozuk pattern tüm filtreyi düşürmesin
            }
        }
        this.cache = { at: now, compiled };
        return compiled;
    }

    private invalidate() {
        this.cache = null;
    }

    async list(): Promise<CommentFilterPatternDTO[]> {
        return (await this.patterns.findAll()).map((a) => this.toDto(a));
    }

    async create(dto: CommentFilterPatternAddDTO): Promise<CommentFilterPatternDTO> {
        this.validateOrThrow(dto);
        const doc = await this.patterns.create(this.toEntityFields(dto));
        this.invalidate();
        return this.toDto(doc);
    }

    async update(id: string, dto: CommentFilterPatternAddDTO): Promise<CommentFilterPatternDTO> {
        this.validateOrThrow(dto);
        const doc = await this.patterns.update(id, this.toEntityFields(dto));
        if (!doc) throw new NotFoundException('filter-pattern', id);
        this.invalidate();
        return this.toDto(doc);
    }

    async delete(id: string) {
        await this.patterns.deleteById(id);
        this.invalidate();
    }

    private validateOrThrow(dto: CommentFilterPatternAddDTO) {
        const err = validatePatternSource(dto);
        if (err) throw new BadRequestException(err);
    }

    private toEntityFields(
        dto: CommentFilterPatternAddDTO,
    ): ICommentFilterPatternFields {
        return {
            pattern: dto.pattern.trim(),
            type: dto.type,
            flag: NON_STORING_ACTIONS.includes(dto.action)
                ? undefined
                : dto.flag?.trim() || undefined,
            action: dto.action,
            banDurationHours:
                dto.action === 'BAN_USER' ? dto.banDurationHours : undefined,
            entityGroup: dto.entityGroup?.trim() || undefined,
            obfuscationResistant: !!dto.obfuscationResistant,
            enabled: dto.enabled ?? true,
            note: dto.note || undefined,
        };
    }

    /**
     * Tüm pattern'leri dosyadakilerle değiştirir. Bir kayıt bile hatalıysa hiçbir şey yazılmaz.
     * Ekleme yarıda kalırsa eski set korunur (bkz. repository `replaceAll`).
     */
    async importReplace(body: unknown): Promise<CommentFilterPatternImportResultDTO> {
        const { items, errors } = validateImport(body);
        if (errors.length) {
            throw new BadRequestException({ message: 'import-invalid', errors });
        }
        try {
            const removed = await this.patterns.replaceAll(
                items.map((a) =>
                    this.toEntityFields(a as CommentFilterPatternAddDTO),
                ),
            );
            return { imported: items.length, removed };
        } finally {
            this.invalidate();
        }
    }

    private toDto(a: any): CommentFilterPatternDTO {
        return {
            _id: String(a._id),
            pattern: a.pattern,
            type: a.type,
            flag: a.flag,
            action: a.action,
            banDurationHours: a.banDurationHours,
            entityGroup: a.entityGroup,
            obfuscationResistant: !!a.obfuscationResistant,
            enabled: a.enabled !== false,
            note: a.note,
        };
    }
}
