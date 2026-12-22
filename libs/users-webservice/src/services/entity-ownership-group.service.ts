import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Optional } from '@ubs-platform/crud-base-common/utils';
import { migrateFromStringToCapability } from '@ubs-platform/users-common';
import {
    ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY,
    ENTITY_OWNERSHIP_GROUP_REPOSITORY,
    ENTITY_OWNERSHIP_REPOSITORY,
    UniqueConstraintError,
    type GroupSort,
    type IEntityOwnershipGroupInvitationModel as EntityOwnershipGroupInvitation,
    type IEntityOwnershipGroupInvitationRepository,
    type IEntityOwnershipGroupModel as EntityOwnershipGroup,
    type IEntityOwnershipGroupRepository,
    type IEntityOwnershipRepository,
    type IGroupUserCapability as GroupUserCapability,
} from '@ubs-platform/users-repository';
import { EntityOwnershipGroupMapper } from '../mapper/entity-ownership-group.mapper';
import {
    EntityOwnershipGroupCommonDTO,
    EntityOwnershipGroupMetaDTO,
    EntityOwnershipGroupSearchDTO,
    EOGCheckUserGroupCapabilityDTO,
    EOGUserCapabilityDTO,
    EOGUserCapabilityInvitationDTO,
    EOGUserCapabilityInviteDTO,
    EOGUserEntityCapabilityDTO,
} from 'libs/users-common/src/entity-ownership-group';
import { UserService } from './user.service';
import {
    Capability,
    UserAuthBackendDTO,
} from '@ubs-platform/users-common';
import { EmailService } from './email.service';
import { SearchRequest } from '@ubs-platform/crud-base-common/search-request';
import { SearchResult } from '@ubs-platform/crud-base-common/search-result';


// TODO: Adjust Member rolündeki kullanıcı Yöneticiyi çıkarabiliyor aşsdlkfaşdslfasdf
// Çok fena buglar bırakmışız valla bunu düzeltmek laızm saşlfksaşdfsakdfşlksşafsaşkflsa
@Injectable()
export class EntityOwnershipGroupService {
    private readonly logger = new Logger(EntityOwnershipGroupService.name, {
        timestamp: true,
    });
    readonly APPLY_TK_LOTUS_MIGRATIONS = process.env['APPLY_TK_LOTUS_MIGRATIONS'] === undefined || process.env['APPLY_TK_LOTUS_MIGRATIONS'] === 'true';

    constructor(
        @Inject(ENTITY_OWNERSHIP_GROUP_REPOSITORY)
        private eogRepository: IEntityOwnershipGroupRepository,
        @Inject(ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY)
        private invitationRepository: IEntityOwnershipGroupInvitationRepository,
        private mapper: EntityOwnershipGroupMapper,
        private userServiceLocal: UserService,
        private emailService: EmailService,
        @Inject(ENTITY_OWNERSHIP_REPOSITORY)
        private eoRepository: IEntityOwnershipRepository,
    ) { }


    public async onModuleInit() {
        await this.eogRepository.ensureIndexes();
        this.logger.debug('EntityOwnershipGroupService initialized');
        await Promise.all([
            this.migrateAllGroupCapabilityToNewStructure(),
            this.migrateAllGroupInvititaionCapabilityToNewStructure(),
        ]);
    }

    async migrateAllGroupCapabilityToNewStructure() {
        const allGroups = await this.eogRepository.findWithLegacyCapabilities();

        for (const group of allGroups) {
            let modified = false;
            for (const userCap of group.userCapabilities) {
                if (userCap.groupCapability) {
                    userCap.groupCapabilities = migrateFromStringToCapability(userCap.groupCapability, this.APPLY_TK_LOTUS_MIGRATIONS);
                    delete userCap.groupCapability;
                    modified = true;
                }
                if (userCap.entityCapabilities) {
                    for (const entityCap of userCap.entityCapabilities) {
                        if (entityCap.capability) {
                            entityCap.capabilities = migrateFromStringToCapability(entityCap.capability, this.APPLY_TK_LOTUS_MIGRATIONS);
                            delete entityCap.capability;
                            modified = true;
                        }
                    }
                }
            }


            if (modified) {
                await this.eogRepository.save(group, { capabilitiesMutated: true });
            }
        }
    }


    async migrateAllGroupInvititaionCapabilityToNewStructure() {
        const allGroups = await this.invitationRepository.findWithLegacyCapabilities();

        for (const invitation of allGroups) {
            let modified = false;
            if (invitation.groupCapability) {
                invitation.groupCapabilities = migrateFromStringToCapability(invitation.groupCapability, this.APPLY_TK_LOTUS_MIGRATIONS);
                delete invitation.groupCapability;
                modified = true;
            }
            if (invitation.entityCapabilities) {
                for (const entityCap of invitation.entityCapabilities) {
                    if (entityCap.capability) {
                        entityCap.capabilities = migrateFromStringToCapability(entityCap.capability, this.APPLY_TK_LOTUS_MIGRATIONS);
                        delete entityCap.capability;
                        modified = true;
                    }
                }
            }

            if (modified) {
                await this.invitationRepository.save(invitation);
            }
        }
    }


    async deleteGroup(id: string) {
        await this.eogRepository.deleteById(id);
    }

    async createGroup(
        eogDto: EntityOwnershipGroupCommonDTO,
        userId: string,
    ): Promise<EntityOwnershipGroupCommonDTO> {
        this.logger.debug('EOG CREATE', eogDto.name);
        if (eogDto.creationKey !== undefined) {
            if (typeof eogDto.creationKey !== 'string' || !eogDto.creationKey.trim() || eogDto.creationKey.length > 200) {
                throw new BadRequestException('Invalid group creation key');
            }
            const key = createHash('sha256').update(`${userId}:${eogDto.creationKey}`).digest('hex');
            const fingerprint = createHash('sha256').update(JSON.stringify({
                name: eogDto.name,
                description: eogDto.description,
                capabilities: eogDto.initialUserEntityCapabilities,
            })).digest('hex');
            const reuse = (group: EntityOwnershipGroup) => {
                if (group.creationFingerprint !== fingerprint) {
                    throw new ConflictException('Group creation key was already used with different input');
                }
                return this.mapper.toDto(group);
            };
            const existing = await this.eogRepository.findByCreationKey(key);
            if (existing) return reuse(existing);
            const entity = await this.mapper.toEntityCreate(eogDto, userId);
            entity.creationKey = key;
            entity.creationFingerprint = fingerprint;
            try {
                await this.eogRepository.save(entity);
            } catch (error: unknown) {
                if (!(error instanceof UniqueConstraintError)) throw error;
                const concurrent = await this.eogRepository.findByCreationKey(key);
                if (!concurrent) throw error;
                return reuse(concurrent);
            }
            return this.mapper.toDto(entity);
        }
        const entity = await this.mapper.toEntityCreate(eogDto, userId);
        await this.eogRepository.save(entity);
        return this.mapper.toDto(entity);
    }

    async editMeta(data: EntityOwnershipGroupMetaDTO) {
        const a = await this.eogRepository.findById(data.id);
        if (!a) {
            throw new Error('EntityOwnershipGroup not found');
        }
        a.name = data.name;
        a.description = data.description;
        await this.eogRepository.save(a);
        return this.mapper.toDto(a);
    }

    async fetchUsersInGroup(id: string): Promise<EOGUserCapabilityDTO[]> {
        const found = await this.eogRepository.findById(id);

        if (!found) {
            throw new Error('EntityOwnershipGroup not found');
        }

        return found.userCapabilities.map((a) => {
            return this.capabilityToDto(a);
        });
    }

    private capabilityToDto(a: GroupUserCapability): EOGUserCapabilityDTO {
        return {
            userId: a.userId!,
            entityCapabilities: a.entityCapabilities?.map((ec) => ({
                entityGroup: ec.entityGroup,
                entityName: ec.entityName,
                capabilities: ec.capabilities,
            })),
            groupCapabilities: a.groupCapabilities,
            userFullName: a.userFullName,
        };
    }

    async hasUserGroupCapability(
        eogCheckCap: EOGCheckUserGroupCapabilityDTO,
    ): Promise<boolean> {
        const group = await this.getById(eogCheckCap.entityOwnershipGroupId);
        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        let requestedCapabilities = eogCheckCap.requestedCapabilities;
        // if (!Array.isArray(requestedCapabilities[0])) {
        //     requestedCapabilities = [requestedCapabilities as number[]];
        // }
        requestedCapabilities = requestedCapabilities as number[][];

        let flag = false;

        for (const requestedCapability of requestedCapabilities) {
            const hasCap = group.userCapabilities?.some(
                (uc) =>
                    uc.userId === eogCheckCap.userId &&
                    requestedCapability.every((cap) => uc.groupCapabilities.includes(cap)),
            );
            if (hasCap) {
                flag = true;
                break;
            }
        }

        return flag;
    }

    async findGroupsUserIn(
        userIds: string[],
    ): Promise<EntityOwnershipGroupCommonDTO[]> {
        return this.eogRepository
            .findByAnyMember(userIds)
            .then((entities) => entities.map((e) => this.mapper.toDto(e)));
    }

    async getByIdPublic(id: string): Promise<EntityOwnershipGroupCommonDTO> {
        const entity = await this.eogRepository.findById(id);
        if (!entity) {
            throw new NotFoundException('EntityOwnershipGroup');
        }
        return await this.mapper.toDto(entity);
    }

    async getById(id: string): Promise<Optional<EntityOwnershipGroup>> {
        return this.eogRepository.findById(id);
    }

    async searchAll(
        searchAndPagination?: EntityOwnershipGroupSearchDTO & SearchRequest,
        user?: UserAuthBackendDTO,
    ): Promise<EntityOwnershipGroupCommonDTO[]> {
        const entities = await this.eogRepository.search(
            this.searchParams(searchAndPagination),
            this.sortOf(searchAndPagination),
        );
        return entities.map((a) => this.mapper.toDto(a));
    }

    async searchPagination(
        searchAndPagination?: EntityOwnershipGroupSearchDTO & SearchRequest,
        user?: UserAuthBackendDTO,
    ): Promise<SearchResult<EntityOwnershipGroupCommonDTO>> {
        const page = searchAndPagination?.page || 0,
            size = searchAndPagination?.size || 10;

        return (
            await this.eogRepository.searchPage(
                this.searchParams(searchAndPagination),
                page,
                size,
                this.sortOf(searchAndPagination),
            )
        ).mapAsync((a) => this.mapper.toDto(a));
    }

    private sortOf(searchAndPagination?: SearchRequest): GroupSort | undefined {
        if (searchAndPagination?.sortBy && searchAndPagination.sortRotation) {
            return {
                field: searchAndPagination.sortBy,
                direction: searchAndPagination.sortRotation,
            };
        }
        return undefined;
    }

    searchParams(
        searchAndPagination:
            | (EntityOwnershipGroupSearchDTO & SearchRequest)
            | undefined,
    ) {
        return {
            descriptionContains: searchAndPagination?.description || undefined,
            nameContains: searchAndPagination?.name || undefined,
            memberUserId: searchAndPagination?.memberUserId || undefined,
        };
    }

    searchByUserId(
        userId: string,
        requestedCapabilities?: number[][],
    ): Promise<EntityOwnershipGroupCommonDTO[]> {
        return this.eogRepository
            .findByMember(userId, requestedCapabilities)
            .then((entities) => entities.map((e) => this.mapper.toDto(e)));
    }

    async addUserCapability(
        groupId: string,
        userCapability: EOGUserCapabilityDTO,
    ): Promise<EntityOwnershipGroupCommonDTO> {
        const group = await this.getById(groupId);
        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        const user = await this.userServiceLocal.findById(
            userCapability.userId,
        );
        userCapability.userFullName = user?.name + ' ' + user?.surname;

        if (
            group.userCapabilities?.some(
                (uc) => uc.userId === userCapability.userId,
            )
        ) {
            this.logger.debug(
                'UserCapability already exists in group',
                groupId,
                userCapability,
            );
            return this.mapper.toDto(group);
        }

        group.userCapabilities = group.userCapabilities || [];
        group.userCapabilities.push(userCapability);
        await this.eogRepository.save(group);
        return this.mapper.toDto(group);
    }

    async removeUserCapability(
        groupId: string,
        userId: string,
        currentUser?: UserAuthBackendDTO,
    ): Promise<void> {
        const group = await this.getById(groupId);
        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        const currentUserCapabilities = group.userCapabilities?.find(
            (uc) => uc.userId === currentUser?.id,
        );
        const currentUserIsOwner =
            currentUserCapabilities?.groupCapabilities?.includes(
                Capability.OWNER,
            ) ?? false;

        if (
            currentUser &&
            !currentUser.roles.includes('ADMIN') &&
            currentUser.id === userId &&
            !currentUserIsOwner
        ) {
            throw new UnauthorizedException(
                `User ${currentUser.id} can't remove themselves from group`,
            );
        }

        const people = group.userCapabilities || [];
        if (people.length === 1) {
            throw new UnauthorizedException(
                `Member can't be removed as the only member.`,
            );
        }

        const removedUserIsOwner = people
            .find((a) => a.userId === userId)
            ?.groupCapabilities?.includes(Capability.OWNER);
        const ownerCount = people.filter((a) =>
            a.groupCapabilities?.includes(Capability.OWNER),
        ).length;

        if (removedUserIsOwner && ownerCount < 2) {
            throw new UnauthorizedException(
                `Owner can't leave Entity Ownership Group ${groupId} as the only owner.`,
            );
        }

        group.userCapabilities = group.userCapabilities?.filter(
            (uc) => !(uc.userId === userId),
        );
        await this.saveUserCapabilitiesWithOptimisticLock(groupId, group);
    }

    async updateUserCapability(
        groupId: string,
        userCapability: EOGUserCapabilityDTO,
        currentUser?: UserAuthBackendDTO,
    ): Promise<EntityOwnershipGroupCommonDTO> {
        const group = await this.eogRepository.findById(groupId);

        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        const currentUserCapabilities = group.userCapabilities?.find(
            (uc) => uc.userId === currentUser?.id,
        );
        const currentUserIsOwner =
            currentUserCapabilities?.groupCapabilities?.includes(
                Capability.OWNER,
            ) ?? false;

        if (
            currentUser &&
            !currentUser.roles.includes('ADMIN') &&
            currentUser.id === userCapability.userId &&
            !currentUserIsOwner
        ) {
            throw new UnauthorizedException(
                `User ${currentUser.id} can't edit their own capabilities`,
            );
        }

        const index = group.userCapabilities?.findIndex(
            (uc) => uc.userId === userCapability.userId,
        );
        if (index === undefined || index < 0) {
            throw new Error('UserCapability not found in group');
        }
        group.userCapabilities[index].entityCapabilities =
            userCapability.entityCapabilities;
        group.userCapabilities[index].groupCapabilities =
            userCapability.groupCapabilities;
        await this.saveUserCapabilitiesWithOptimisticLock(groupId, group);
        return this.mapper.toDto(group);
    }

    private async saveUserCapabilitiesWithOptimisticLock(
        groupId: string,
        group: EntityOwnershipGroup,
    ) {
        if (!(await this.eogRepository.saveMembersIfUnchanged(group))) {
            throw new ConflictException(
                `Entity Ownership Group ${groupId} was modified concurrently. Please retry.`,
            );
        }
    }

    async addUserCapabilityInvite(
        groupId: string,
        userCapability: EOGUserCapabilityInviteDTO,
        currentUser: UserAuthBackendDTO,
    ): Promise<void> {
        const group = await this.getById(groupId);
        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        const userInvited = await this.userServiceLocal.findUserByLogin({
            login: userCapability.userLogin,
            password: '',
        });
        if (!userInvited) {
            throw new Error('Invited user not found');
        }
        if (userInvited.id === currentUser.id) {
            throw new UnauthorizedException(
                `User ${currentUser.id} can't give capabilities to themselves`,
            );
        }

        const invitedByName = `${currentUser.name} ${currentUser.surname}`;
        const name = group.name;
        const emailTemplate = 'lotus-publisher-team-invitation';
        const emailSubject = 'ubs-user-email-change-title';
        // const invitationKey =
        //     Math.random().toString(36).substring(2, 15) +
        //     Math.random().toString(36).substring(2, 15);

        if (
            group.userCapabilities?.some((uc) => uc.userId === userInvited.id)
        ) {
            this.logger.debug(
                'UserCapability already exists in group',
                groupId,
                userCapability,
            );
            return;
        }

        if (userInvited.kind === 'SERVICE') {
            // Nobody can accept on behalf of a service account, so it joins
            // directly; the group side has already authorised this.
            const serviceUserId = String(userInvited.id);
            await this.addUserCapability(String(group._id), {
                userId: serviceUserId,
                userFullName: userInvited.name,
                entityCapabilities: this.eogCapabilitiesToEntity(
                    userCapability.entityCapabilities,
                ),
                groupCapabilities: userCapability.capabilities,
            });
            await this.eoRepository.removeUserFromGroupOwnerships(
                String(group._id),
                serviceUserId,
            );
            return;
        }

        let existingInvite = await this.invitationRepository.findForGroupAndInvitedUser(
            groupId,
            userInvited.id,
        );
        const eogCapabilities = userCapability.entityCapabilities;
        if (!existingInvite) {
            existingInvite = this.invitationRepository.newModel({
                invitedUserName: `${userInvited.name} ${userInvited.surname}`,
                invitedUserId: userInvited.id,
                invitedByUserId: currentUser.id,
                invitedByUserName: invitedByName,
                entityOwnershipGroupId: groupId,
                groupCapabilities: userCapability.capabilities,
                entityCapabilities:
                    this.eogCapabilitiesToEntity(eogCapabilities),
                eogName: group.name,
                eogId: group._id,
                eogDescription: group.description,
            });
        }

        await this.invitationRepository.save(existingInvite);

        await this.emailService.sendEmail(
            userInvited,
            emailSubject,
            emailTemplate,
            {
                name,
                invitedBy: invitedByName,
            },
        );
    }

    private eogCapabilitiesToEntity(
        eogCapabilities: EOGUserEntityCapabilityDTO[],
    ): EOGUserEntityCapabilityDTO[] {
        return eogCapabilities.map((ec) => ({
            entityGroup: ec.entityGroup,
            entityName: ec.entityName,
            capabilities: ec.capabilities,
        }));
    }

    async addUserCapabilityAcceptInvite(
        inviteId: string,
        currentUser: UserAuthBackendDTO,
    ): Promise<void> {
        const invite = await this.invitationRepository.findById(inviteId);
        if (!invite) {
            throw new Error('Invitation not found');
        }

        if (invite.invitedUserId !== currentUser.id) {
            throw new Error('Invitation does not belong to the current user');
        }

        const group = await this.getById(invite.entityOwnershipGroupId);
        if (!group) {
            throw new Error('EntityOwnershipGroup not found');
        }

        const userCapability: EOGUserCapabilityDTO = {
            userId: invite.invitedUserId,
            entityCapabilities: invite.entityCapabilities?.map((ec) => ({
                entityGroup: ec.entityGroup,
                entityName: ec.entityName,
                capabilities: ec.capabilities,
            })),
            userFullName: invite.invitedUserName,
            groupCapabilities: invite.groupCapabilities,
        };

        await this.addUserCapability(group._id!, userCapability);

        // Davet kullanıldıktan sonra silinir
        await this.invitationRepository.deleteById(invite._id);
        await this.removeUserInEntityCapability(group, invite);
    }

    private async removeUserInEntityCapability(group: EntityOwnershipGroup, invite: EntityOwnershipGroupInvitation) {
        await this.eoRepository.removeUserFromGroupOwnerships(
            String(group._id),
            invite.invitedUserId,
        );
    }

    async removeInvitationAdmin(invitationId: string) {
        await this.invitationRepository.deleteById(invitationId);
    }

    async refuseUserCapabilityInvite(
        inviteId: string,
        currentUser: UserAuthBackendDTO,
    ) {
        await this.invitationRepository.deleteForInvitedUser(inviteId, currentUser.id);
    }

    async fetchCurrentUserInvitations(
        currentUserId: string,
    ): Promise<EOGUserCapabilityInvitationDTO[]> {
        return this.invitationRepository
            .listForInvitedUser(currentUserId)
            .then((invitations) =>
                invitations.map((invite) => this.invitationToDto(invite)),
            );
    }

    private invitationToDto(
        invite: EntityOwnershipGroupInvitation,
    ): EOGUserCapabilityInvitationDTO {
        return {
            entityCapabilities: this.eogEntityCapabilitiesToDto(invite),
            userId: invite.invitedUserId,
            groupCapabilities: invite.groupCapabilities,
            userName: invite.invitedUserName,
            invitedByUserId: invite.invitedByUserId,
            invitedByUserName: invite.invitedByUserName,
            invitationId: invite._id,
            eogName: invite.eogName,
            eogId: invite.eogId,
            eogDescription: invite.eogDescription,
        } as EOGUserCapabilityInvitationDTO;
    }

    private eogEntityCapabilitiesToDto(
        invite: EntityOwnershipGroupInvitation,
    ): EOGUserEntityCapabilityDTO[] {
        return invite.entityCapabilities.map((ec) => ({
            entityGroup: ec.entityGroup,
            entityName: ec.entityName,
            capabilities: ec.capabilities,
        }));
    }

    async fetchUserCapabilityInvitations(
        id: string,
    ): Promise<EOGUserCapabilityInvitationDTO[]> {
        return this.invitationRepository
            .listForGroup(id)
            .then((invitations) =>
                invitations.map((invite) => this.invitationToDto(invite)),
            );
    }
}
