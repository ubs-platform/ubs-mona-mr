import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BaseCrudService } from '@ubs-platform/crud-base';
import {
  GreenhatProjectDTO,
  GreenhatProjectSearchDTO,
} from '@ubs-platform/greenhat-common';
import { DOC_PROJECT_REPOSITORY } from '@ubs-platform/greenhat-repository';
import type {
  IDocProjectModel,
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

@Injectable()
export class ProjectService extends BaseCrudService<
  IDocProjectModel,
  string,
  GreenhatProjectDTO,
  GreenhatProjectDTO,
  GreenhatProjectSearchDTO
> {
  constructor(
    @Inject(DOC_PROJECT_REPOSITORY)
    private readonly repository: IDocProjectRepository,
    private readonly eoService: EntityOwnershipService,
  ) {
    super(repository);
  }

  generateNewModel(): IDocProjectModel {
    return this.repository.newModel();
  }

  getIdFieldNameFromInput(i: GreenhatProjectDTO): string {
    return i._id!;
  }

  getIdFieldNameFromModel(i: IDocProjectModel): string {
    return i._id.toString();
  }

  async toOutput(m: IDocProjectModel): Promise<GreenhatProjectDTO> {
    return {
      _id: m._id.toString(),
      slug: m.slug,
      title: m.title,
      description: m.description,
      visibility: m.visibility,
      deactivated: m.deactivated,
      createdBy: m.createdBy,
      updatedBy: m.updatedBy,
    };
  }

  moveIntoModel(
    model: IDocProjectModel,
    i: GreenhatProjectDTO,
  ): IDocProjectModel | Promise<IDocProjectModel> {
    model.slug = (i.slug || this.generateTimeSlug()).trim();
    model.title = i.title?.trim();
    model.description = i.description?.trim() || '';
    model.visibility = i.visibility || 'private';
    return model;
  }

  async beforeCreateOrEdit(
    model: IDocProjectModel,
    input: GreenhatProjectDTO,
    mode: 'EDIT' | 'CREATE',
    user?: UserAuthBackendDTO,
  ): Promise<void> {
    if (mode === 'CREATE') {
      model.createdBy = user?.id || 'system';
      model.deactivated = false;
      model.slug = (input.slug || this.generateTimeSlug()).trim();
    }
    model.updatedBy = user?.id || model.updatedBy;
  }

  async searchParams(
    s?: Partial<GreenhatProjectSearchDTO>,
    u?: UserAuthBackendDTO,
  ): Promise<any> {
    let ownedIds: string[] | undefined;

    if (s?.admin !== 'true') {
      if (!u) {
        throw new ForbiddenException('User information is required for search');
      }

      ownedIds = await lastValueFrom(
        this.eoService.searchOwnershipEntityIdsByUser({
          entityGroup: GREENHAT_ENTITY_GROUP,
          entityName: GREENHAT_ENTITY_NAME_PROJECT,
          userId: u.id,
          ...(s?.entityOwnershipGroupId
            ? { entityOwnershipGroupId: s.entityOwnershipGroupId }
            : {}),
          // capabilityAtLeastOne: PROJECT_READ_CAPABILITIES,
          requestedCapabilities: [[Capability.OWNER], [Capability.EDIT], [Capability.VIEW]],
        }),
      );
    }

    return this.repository.searchQuery(s, ownedIds);
  }

  override async afterCreate(
    m: GreenhatProjectDTO,
    input: GreenhatProjectDTO,
    user?: UserAuthBackendDTO,
  ): Promise<void> {
    if (!user || !m._id) {
      return;
    }

    await this.eoService.insertOwnership({
      entityGroup: GREENHAT_ENTITY_GROUP,
      entityName: GREENHAT_ENTITY_NAME_PROJECT,
      entityId: m._id,
      overriderRoles: [],
      userCapabilities: [{ userId: user.id, capabilities: [Capability.OWNER] }],
      entityOwnershipGroupId: input.entityOwnershipGroupId as unknown as string,
    });
  }

  override async remove(
    id: string,
    user?: UserAuthBackendDTO,
  ): Promise<GreenhatProjectDTO> {
    const existing = await this.repository.softDelete(id, user?.id);
    if (!existing) {
      throw new NotFoundException('Project not found');
    }
    return this.toOutput(existing);
  }

  private generateTimeSlug(): string {
    return new Date().toISOString().replace(/[-:.TZ]/g, '');
  }
}
