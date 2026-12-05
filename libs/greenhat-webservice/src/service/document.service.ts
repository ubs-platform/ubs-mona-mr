import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GreenhatDocumentAddDTO,
  GreenhatDocumentContentPutDTO,
  GreenhatDocumentDTO,
  GreenhatDocumentListDTO,
  GreenhatDocumentRemovePreviewDTO,
  GreenhatDocumentRemoveResultDTO,
  GreenhatDocumentRenameDTO,
  GreenhatLocalizedContentDTO,
} from '@ubs-platform/greenhat-common';
import {
  DOC_ARTICLE_REPOSITORY,
  DOC_PROJECT_REPOSITORY,
} from '@ubs-platform/greenhat-repository';
import type {
  IDocArticleModel,
  IDocArticleRepository,
  IDocLocalizedContent,
  IDocProjectRepository,
} from '@ubs-platform/greenhat-repository';
import {
  EntityOwnershipService,
} from '@ubs-platform/users-microservice-helper';
import { Capability, UserAuthBackendDTO } from '@ubs-platform/users-common';
import { lastValueFrom } from 'rxjs';

const GREENHAT_ENTITY_GROUP = 'GREENHAT';
const GREENHAT_ENTITY_NAME_PROJECT = 'PROJECT';
const PROJECT_READ_CAPABILITIES = ['OWNER', 'EDITOR', 'VIEWER'];
const PROJECT_EDIT_CAPABILITIES = ['OWNER', 'EDITOR'];
const LOCALE_KEY_REGEX = /^[a-z]{2}-[a-z]{2}$/;

@Injectable()
export class DocumentService {
  constructor(
    @Inject(DOC_ARTICLE_REPOSITORY)
    private readonly articles: IDocArticleRepository,
    @Inject(DOC_PROJECT_REPOSITORY)
    private readonly projects: IDocProjectRepository,
    private readonly eoService: EntityOwnershipService,
  ) {}

  async addDocument(
    input: GreenhatDocumentAddDTO,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentDTO> {
    const project = await this.projects.findActive(input.projectId);

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.assertProjectEditCapability(project._id.toString(), user);

    const name = input.name?.trim();
    if (!name) {
      throw new BadRequestException('Document name is required');
    }

    const nameLower = name.toLocaleLowerCase('en-US');
    const existingByName = await this.articles.findActiveByNameLower(
      project._id,
      nameLower,
    );

    if (existingByName) {
      throw new ConflictException('Document name must be unique in project');
    }

    let parent: IDocArticleModel | null = null;
    if (input.parentId) {
      parent = await this.articles.findActive(input.parentId, project._id);

      if (!parent) {
        throw new NotFoundException('Parent document not found in this project');
      }
    }

    const slug = (input.slug || this.generateTimeSlug()).trim();
    const path = parent ? `${parent.path}/${slug}` : slug;

    const doc = this.articles.newModel();
    doc.projectId = project._id;
    doc.parentId = parent ? parent._id : null;
    doc.ancestors = parent ? [...(parent.ancestors || []), parent._id] : [];
    doc.slug = slug;
    doc.path = path;
    doc.name = name;
    doc.nameLower = nameLower;
    doc.createdBy = user.id;
    doc.updatedBy = user.id;
    doc.deactivated = false;

    if (input.initialLocale || input.initialTitle) {
      const locale = input.initialLocale || 'tr-tr';
      this.validateLocale(locale);
      const title = input.initialTitle?.trim() || name;
      doc.titlesByLocale = new Map([[locale, title]]);
    }

    try {
      const saved = await this.articles.save(doc);
      return this.toDocumentDto(saved);
    } catch (err) {
      throw new ConflictException('Document creation failed due to unique constraint');
    }
  }

  async renameDocument(
    input: GreenhatDocumentRenameDTO,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentDTO> {
    const doc = await this.articles.findActive(input.documentId);

    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    await this.assertProjectEditCapability(doc.projectId.toString(), user);

    const name = input.name?.trim();
    if (!name) {
      throw new BadRequestException('Document name is required');
    }

    const nameLower = name.toLocaleLowerCase('en-US');
    const duplicate = await this.articles.findActiveByNameLower(
      doc.projectId,
      nameLower,
      doc._id,
    );

    if (duplicate) {
      throw new ConflictException('Document name must be unique in project');
    }

    doc.name = name;
    doc.nameLower = nameLower;
    doc.updatedBy = user.id;

    await this.articles.save(doc);
    return this.toDocumentDto(doc);
  }

  async removeDocumentRecursive(
    documentId: string,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentRemoveResultDTO> {
    const root = await this.articles.findActive(documentId);

    if (!root) {
      throw new NotFoundException('Document not found');
    }

    await this.assertProjectEditCapability(root.projectId.toString(), user);

    const removedCount = await this.articles.deactivateSubtree(
      root.projectId,
      root._id,
      user.id,
    );

    return {
      removedCount,
      rootDocumentId: root._id.toString(),
    };
  }

  async previewRecursiveRemove(
    documentId: string,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentRemovePreviewDTO> {
    const root = await this.articles.findActive(documentId);

    if (!root) {
      throw new NotFoundException('Document not found');
    }

    await this.assertProjectEditCapability(root.projectId.toString(), user);

    const [descendantCount, directChildrenCount] = await Promise.all([
      this.articles.countActiveDescendants(root.projectId, root._id),
      this.articles.countActiveChildren(root.projectId, root._id),
    ]);

    return {
      rootDocumentId: root._id.toString(),
      directChildrenCount,
      descendantCount,
      totalWillBeRemoved: descendantCount + 1,
    };
  }

  async listDocuments(
    input: GreenhatDocumentListDTO,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentDTO[]> {
    const project = await this.projects.findActive(input.projectId);

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    await this.assertProjectReadCapability(project._id.toString(), user);

    if (input.parentId) {
      const parent = await this.articles.findActive(
        input.parentId,
        project._id,
      );

      if (!parent) {
        throw new NotFoundException('Parent document not found in this project');
      }
    }

    const docs = await this.articles.listChildren(
      project._id,
      input.parentId || null,
    );

    return docs.map((doc) => this.toDocumentDto(doc));
  }

  async putDocumentContent(
    documentId: string,
    input: GreenhatDocumentContentPutDTO,
    user: UserAuthBackendDTO,
  ): Promise<GreenhatDocumentDTO> {
    this.validateLocale(input.locale);

    if (input.type !== 'text') {
      throw new BadRequestException('Only text type is supported for now');
    }

    const doc = await this.articles.findActive(documentId);

    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    await this.assertProjectEditCapability(doc.projectId.toString(), user);

    const contents = this.ensureMap<IDocLocalizedContent>(doc.contentsByLocale);
    contents.set(input.locale, {
      type: 'text',
      content: input.content,
      updatedBy: user.id,
      updatedAt: new Date(),
    });
    doc.contentsByLocale = contents;

    if (input.title?.trim()) {
      const titles = this.ensureMap<string>(doc.titlesByLocale);
      titles.set(input.locale, input.title.trim());
      doc.titlesByLocale = titles;
    }

    doc.updatedBy = user.id;
    await this.articles.save(doc);
    return this.toDocumentDto(doc);
  }

  private async assertProjectEditCapability(
    projectId: string,
    user: UserAuthBackendDTO,
  ): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    const capability = await lastValueFrom(
      this.eoService.hasOwnership({
        entityGroup: GREENHAT_ENTITY_GROUP,
        entityName: GREENHAT_ENTITY_NAME_PROJECT,
        entityId: projectId,
        userId: user.id,
        // TODO: Detaylandırılacak.
        requestedCapabilities: [[Capability.OWNER], [Capability.EDIT]],
      }),
    );

    if (!capability?.userId) {
      throw new ForbiddenException('You do not have edit permission for this project');
    }
  }

  private async assertProjectReadCapability(
    projectId: string,
    user: UserAuthBackendDTO,
  ): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    const capability = await lastValueFrom(
      this.eoService.hasOwnership({
        entityGroup: GREENHAT_ENTITY_GROUP,
        entityName: GREENHAT_ENTITY_NAME_PROJECT,
        entityId: projectId,
        userId: user.id,
        requestedCapabilities: [[Capability.OWNER], [Capability.EDIT], [Capability.VIEW]],
      }),
    );

    if (!capability?.userId) {
      throw new ForbiddenException('You do not have read permission for this project');
    }
  }

  private validateLocale(locale: string) {
    if (!LOCALE_KEY_REGEX.test(locale)) {
      throw new BadRequestException('Locale key must look like en-us or tr-tr');
    }
  }

  private toDocumentDto(doc: IDocArticleModel): GreenhatDocumentDTO {
    return {
      _id: doc._id.toString(),
      projectId: doc.projectId.toString(),
      parentId: doc.parentId ? doc.parentId.toString() : null,
      ancestors: (doc.ancestors || []).map((a) => a.toString()),
      slug: doc.slug,
      path: doc.path,
      name: doc.name,
      titlesByLocale: this.mapToRecord<string>(doc.titlesByLocale),
      contentsByLocale: this.mapLocalizedContents(doc.contentsByLocale),
      deactivated: doc.deactivated,
      createdBy: doc.createdBy,
      updatedBy: doc.updatedBy,
    };
  }

  private mapLocalizedContents(
    input:
      | Map<string, IDocLocalizedContent>
      | Record<string, IDocLocalizedContent>
      | undefined,
  ): Record<string, GreenhatLocalizedContentDTO> {
    const raw = this.mapToRecord<IDocLocalizedContent>(input);
    const out: Record<string, GreenhatLocalizedContentDTO> = {};
    for (const [locale, value] of Object.entries(raw)) {
      out[locale] = {
        type: value.type,
        content: value.content,
        updatedBy: value.updatedBy,
        updatedAt: value.updatedAt
          ? new Date(value.updatedAt).toISOString()
          : undefined,
      };
    }
    return out;
  }

  private mapToRecord<T>(
    input: Map<string, T> | Record<string, T> | undefined,
  ): Record<string, T> {
    if (!input) {
      return {};
    }
    if (input instanceof Map) {
      return Object.fromEntries(input.entries());
    }
    return { ...input };
  }

  private ensureMap<T>(
    input: Map<string, T> | Record<string, T> | undefined,
  ): Map<string, T> {
    if (input instanceof Map) {
      return input;
    }
    if (!input) {
      return new Map<string, T>();
    }
    return new Map<string, T>(Object.entries(input));
  }

  private isAdmin(user: UserAuthBackendDTO): boolean {
    const normalizedRoles = (user.roles || []).map((r) => r.toLowerCase());
    return normalizedRoles.includes('admin');
  }

  private generateTimeSlug(): string {
    return new Date().toISOString().replace(/[-:.TZ]/g, '');
  }
}
