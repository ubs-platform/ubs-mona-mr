import { Inject, Injectable } from '@nestjs/common';
import {
    ENTITY_OWNERSHIP_GROUP_REPOSITORY,
    type IEntityOwnershipGroupModel as EntityOwnershipGroup,
    type IEntityOwnershipGroupRepository,
} from '@ubs-platform/users-repository';
import {
    Capability,
    EntityOwnershipGroupCommonDTO,
    EntityOwnershipGroupDTO,
} from '@ubs-platform/users-common';
import { UserService } from '../services/user.service';

@Injectable()
export class EntityOwnershipGroupMapper {
    constructor(
        @Inject(ENTITY_OWNERSHIP_GROUP_REPOSITORY)
        private repository: IEntityOwnershipGroupRepository,
        private userServiceLocal: UserService,
    ) {}

    async toEntityCreate(
        eogDto: EntityOwnershipGroupCommonDTO,
        currentUserId: string,
    ) {
        const user = await this.userServiceLocal.findById(currentUserId);
        return this.repository.newModel({
            name: eogDto.name,
            description: eogDto.description,
            userCapabilities: [
                {
                    userId: currentUserId,
                    userFullName: user?.name + ' ' + user?.surname,
                    entityCapabilities: eogDto.initialUserEntityCapabilities,
                    // groupCapability: 'OWNER',
                    groupCapabilities: [Capability.OWNER]
                },
            ],
            
        });
    }

    async editExisting(
        existing: EntityOwnershipGroup,
        eogDto: EntityOwnershipGroupDTO,
    ) {
        existing.name = eogDto.name;
        existing.description = eogDto.description;

        return existing;
    }

    toDto(eog: EntityOwnershipGroup) {
        return {
            id: eog._id.toString(),
            name: eog.name,
            description: eog.description,
            // userCapabilities: eog.userCapabilities.map((a) => ({
            //     userId: a.userId,
            //     entityCapabilities: a.entityCapabilities,
            //     groupCapability: a.groupCapability,
            //     userFullName: a.userFullName,
            // })),
        } as EntityOwnershipGroupCommonDTO;
    }
}
