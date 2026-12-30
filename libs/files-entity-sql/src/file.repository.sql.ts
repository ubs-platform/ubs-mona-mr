import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type {
    IFileModel,
    IFileRepository,
    IScaledImage,
} from '@ubs-platform/files-repository';
import { randomUUID } from 'crypto';
import { EntityManager, Equal, LessThanOrEqual, Repository } from 'typeorm';
import {
    FileChunkEntity,
    FileEntity,
    FileScaledImageEntity,
} from './file.entities';

const CHUNK_BYTES = 1024 * 1024;

/** Default life of a file, as in the Mongo schema. */
const DEFAULT_EXPIRY_MS = 3600000;

const COLUMNS = [
    'name',
    'category',
    'mimeType',
    'length',
    'date',
    'lastFetch',
    'userId',
    'volatile',
    'needAuthorizationAtView',
    'expireAt',
] as const;

type Columns = Pick<FileEntity, (typeof COLUMNS)[number]>;

/** What a model looked like when it was loaded or last saved. */
interface Snapshot {
    id: string;
    contentId: string;
    file: Buffer;
    columns: Columns;
}

/**
 * TypeORM's own `save` is not used. A model can be saved long after it was
 * loaded (the file service stores `lastFetch` in the background), and `save`
 * would then insert a deleted file again and overwrite newer content.
 */
@Injectable()
export class SqlFileRepository implements IFileRepository {
    private readonly snapshots = new WeakMap<IFileModel, Snapshot>();

    constructor(
        @InjectRepository(FileEntity)
        private readonly files: Repository<FileEntity>,
    ) {}

    async findByCategoryAndName(
        category: string,
        name: string,
    ): Promise<FileEntity | null> {
        // One snapshot of the database, so the content belongs to the row.
        return this.files.manager.transaction(
            'REPEATABLE READ',
            async (manager) => {
                const model = await manager.findOneBy(FileEntity, {
                    category: Equal(String(category)),
                    name: Equal(String(name)),
                });
                if (!model) return null;

                const scaled = await manager.find(FileScaledImageEntity, {
                    where: { fileId: model.id },
                    order: { width: 'ASC' },
                });
                const contents = await this.readContents(manager, model.id);
                const content = (id: string) =>
                    contents.get(id) ?? Buffer.alloc(0);

                model.file = content(model.contentId);
                model.scaledImages = scaled.map(({ width, contentId }) => ({
                    width,
                    file: contentId ? content(contentId) : null,
                    useSame: !contentId,
                }));
                this.remember(model);
                return model;
            },
        );
    }

    newModel(): FileEntity {
        const now = new Date();
        return Object.assign(this.files.create(), {
            date: now,
            lastFetch: now,
            volatile: false,
            needAuthorizationAtView: false,
            expireAt: new Date(now.getTime() + DEFAULT_EXPIRY_MS),
            scaledImages: [],
        });
    }

    /**
     * Writes only what changed since the model was loaded. New content is
     * recognised by a different `file` buffer, not by changed bytes in it.
     * Throws when the file has been deleted in the meantime.
     */
    async save(model: IFileModel): Promise<IFileModel> {
        const entity = model as FileEntity;
        const loaded = this.snapshots.get(entity);
        const contentChanged = !loaded || loaded.file !== entity.file;
        const contentId = contentChanged ? randomUUID() : loaded.contentId;

        const id = await this.files.manager.transaction(async (manager) => {
            const columns = this.columnsOf(entity);
            if (!loaded) {
                const created = manager.create(FileEntity, {
                    ...columns,
                    contentId,
                });
                await manager.insert(FileEntity, created);
                await this.writeContent(
                    manager,
                    created.id,
                    contentId,
                    entity.file,
                );
                await this.addScaledImages(
                    manager,
                    created.id,
                    entity.scaledImages,
                );
                return created.id;
            }

            const current = await manager.findOne(FileEntity, {
                where: { id: loaded.id },
                lock: { mode: 'pessimistic_write' },
            });
            if (!current) {
                throw new Error('The file no longer exists');
            }

            const changes: Partial<FileEntity> = this.changedColumns(
                loaded.columns,
                columns,
            );
            if (contentChanged) changes.contentId = contentId;
            if (Object.keys(changes).length) {
                await manager.update(FileEntity, { id: loaded.id }, changes);
            }

            if (contentChanged) {
                await manager.delete(FileScaledImageEntity, {
                    fileId: loaded.id,
                });
                await manager.delete(FileChunkEntity, { fileId: loaded.id });
                await this.writeContent(
                    manager,
                    loaded.id,
                    contentId,
                    entity.file,
                );
                await this.addScaledImages(
                    manager,
                    loaded.id,
                    entity.scaledImages,
                );
            } else if (current.contentId === loaded.contentId) {
                // Otherwise the images were made from content replaced since.
                await this.addScaledImages(
                    manager,
                    loaded.id,
                    entity.scaledImages,
                );
            }
            return loaded.id;
        });

        entity.id = id;
        entity.contentId = contentId;
        this.remember(entity);
        return entity;
    }

    async deleteOneByName(name: string): Promise<void> {
        const found = await this.files.findOne({
            select: { id: true },
            where: { name: Equal(String(name)) },
        });
        if (found) await this.files.delete({ id: found.id });
    }

    async deleteByCategoryAndName(
        category: string,
        name: string,
    ): Promise<boolean> {
        const result = await this.files.delete({
            category: Equal(String(category)),
            name: Equal(String(name)),
        });
        return !!result.affected;
    }

    async deleteExpiredVolatile(now: Date): Promise<number> {
        const result = await this.files.delete({
            volatile: true,
            expireAt: LessThanOrEqual(now),
        });
        return result.affected ?? 0;
    }

    private async readContents(manager: EntityManager, fileId: string) {
        const chunks = await manager.find(FileChunkEntity, {
            where: { fileId },
            order: { contentId: 'ASC', position: 'ASC' },
        });
        const parts = new Map<string, Buffer[]>();
        for (const { contentId, data } of chunks) {
            if (!parts.has(contentId)) parts.set(contentId, []);
            parts.get(contentId)!.push(data);
        }
        return new Map(
            [...parts].map(([contentId, data]) => [
                contentId,
                Buffer.concat(data),
            ]),
        );
    }

    private async writeContent(
        manager: EntityManager,
        fileId: string,
        contentId: string,
        content: Buffer,
    ) {
        for (let i = 0; i * CHUNK_BYTES < content.length; i++) {
            await manager.insert(FileChunkEntity, {
                contentId,
                position: i,
                fileId,
                data: content.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES),
            });
        }
    }

    /** Adds the widths that are not stored yet. The file row must be locked. */
    private async addScaledImages(
        manager: EntityManager,
        fileId: string,
        images: IScaledImage[] = [],
    ) {
        if (!images.length) return;
        const stored = await manager.find(FileScaledImageEntity, {
            select: { width: true },
            where: { fileId },
        });
        const widths = new Set(stored.map((image) => image.width));
        for (const { width, file, useSame } of images) {
            if (widths.has(width)) continue;
            widths.add(width);
            const contentId = useSame || !file ? null : randomUUID();
            await manager.insert(FileScaledImageEntity, {
                fileId,
                width,
                contentId,
            });
            if (contentId) {
                await this.writeContent(
                    manager,
                    fileId,
                    contentId,
                    file as Buffer,
                );
            }
        }
    }

    private columnsOf(model: FileEntity): Columns {
        return Object.fromEntries(
            COLUMNS.map((key) => [key, model[key]]),
        ) as unknown as Columns;
    }

    private changedColumns(before: Columns, after: Columns): Partial<Columns> {
        return Object.fromEntries(
            Object.entries(after).filter(
                ([key, value]) => value?.valueOf() !== before[key]?.valueOf(),
            ),
        );
    }

    private remember(model: FileEntity) {
        this.snapshots.set(model, {
            id: model.id,
            contentId: model.contentId,
            file: model.file,
            columns: this.columnsOf(model),
        });
    }
}
