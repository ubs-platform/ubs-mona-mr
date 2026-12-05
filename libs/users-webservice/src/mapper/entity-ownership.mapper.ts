import { EntityOwnershipDTO } from '@ubs-platform/users-common';
import { Inject, Injectable } from '@nestjs/common';
import {
    ENTITY_OWNERSHIP_REPOSITORY,
    type IEntityOwnershipModel as EntityOwnership,
    type IEntityOwnershipRepository,
} from '@ubs-platform/users-repository';
@Injectable()
export class EntityOwnershipMapper {
    constructor(
        @Inject(ENTITY_OWNERSHIP_REPOSITORY)
        private repository: IEntityOwnershipRepository,
    ) {}
    toDto(entityOwnership: EntityOwnership) {
        return {
            entityGroup: entityOwnership.entityGroup,
            entityId: entityOwnership.entityId,
            entityName: entityOwnership.entityName,
            overriderRoles: entityOwnership.overriderRoles?.map((a) => a),
            userCapabilities: entityOwnership.userCapabilities.map((a) => ({
                userId: a.userId,
                capabilities: a.capabilities,
            })),
            entityOwnershipGroupId: entityOwnership.entityOwnershipGroupId,
        } as EntityOwnershipDTO;
    }

    toEntity(entityOwnership: EntityOwnershipDTO) {
        return this.repository.newModel({
            entityGroup: entityOwnership.entityGroup,
            entityId: entityOwnership.entityId,
            entityName: entityOwnership.entityName,
            overriderRoles: entityOwnership.overriderRoles,
            entityOwnershipGroupId: entityOwnership.entityOwnershipGroupId,
            userCapabilities: entityOwnership.userCapabilities.map((a) => {
                return {
                    userId: a.userId,
                    // capability: a.capability,
                    capabilities: a.capabilities,
                };
            }),
        });
    }

    toEntityEditWithMembers(
        existingEntity: EntityOwnership,
        entityOwnership: EntityOwnershipDTO,
    ) {
        // existingEntity.fileUploadAllowedFormats =
        //   entityOwnership.fileUploadAllowedFormats;
        // existingEntity.fileUploadMaxLengthBytes =
        //   entityOwnership.fileUploadMaxLengthBytes;
        // existingEntity.entityGroup = entityOwnership.entityGroup;
        // existingEntity.entityId = entityOwnership.entityId;
        // existingEntity.entityName = entityOwnership.entityName;
        // existingEntity.overriderRoles = entityOwnership.overriderRoles;
        existingEntity.entityOwnershipGroupId =
            entityOwnership.entityOwnershipGroupId;
        existingEntity.userCapabilities = entityOwnership.userCapabilities;
        existingEntity.entityOwnershipGroupId =
            entityOwnership.entityOwnershipGroupId;
        existingEntity.userCapabilities = entityOwnership.userCapabilities.map(
            (a) => ({
                userId: a.userId,
                capability: a.capability,
                capabilities: a.capabilities,
            }),
        );
        return existingEntity;
    }

    toEntityEdit(
        existingEntity: EntityOwnership,
        entityOwnership: EntityOwnershipDTO,
    ) {
        // existingEntity.fileUploadAllowedFormats =
        //   entityOwnership.fileUploadAllowedFormats;
        // existingEntity.fileUploadMaxLengthBytes =
        //   entityOwnership.fileUploadMaxLengthBytes;
        // existingEntity.entityGroup = entityOwnership.entityGroup;
        // existingEntity.entityId = entityOwnership.entityId;
        // existingEntity.entityName = entityOwnership.entityName;
        // existingEntity.overriderRoles = entityOwnership.overriderRoles;
        existingEntity.entityOwnershipGroupId =
            entityOwnership.entityOwnershipGroupId;
        existingEntity.userCapabilities = entityOwnership.userCapabilities;
        existingEntity.entityOwnershipGroupId =
            entityOwnership.entityOwnershipGroupId;
        return existingEntity;
    }
}
