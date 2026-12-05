import { Inject, Injectable } from '@nestjs/common';
import {
  ENTITY_PROPERTY_REPOSITORY,
  type IEntityPropertyModel,
  type IEntityPropertyRepository,
} from '@ubs-platform/files-repository';
import {
  EntityPropertyDto,
  EntityPropertySearchDto,
} from '../dto/entity-property-dto';

@Injectable()
export class EntityPropertyService {
  constructor(
    @Inject(ENTITY_PROPERTY_REPOSITORY)
    private properties: IEntityPropertyRepository
  ) {}

  async update(ep: EntityPropertyDto) {
    let model = await this.properties.findByCategory(ep.category);
    if (!model) {
      model = this.properties.newModel();
      model.category = ep.category;
    }
    model.serviceTcpHost = ep.serviceTcpHost;
    model.serviceTcpPort = ep.serviceTcpPort;
    const finalVal = await this.properties.save(model);
    return this.mapToDto(finalVal);
  }

  async findOne(
    ep: EntityPropertySearchDto
  ): Promise<EntityPropertyDto | null> {
    const model = await this.properties.findByCategory(ep.category);
    if (model) {
      return this.mapToDto(model);
    }
    return null;
    // model.nestTcpUrl = ep.nestTcpUrl;
    // model.maxFileSizeBytes = ep.maxFileSizeBytes;
    // model.volatileAtInitialized = ep.volatileAtInitialized;
  }

  private mapToDto(model: IEntityPropertyModel) {
    return {
      category: model.category,
      serviceTcpPort: model.serviceTcpPort,
      serviceTcpHost: model.serviceTcpHost,
    } as EntityPropertyDto;
  }
}
