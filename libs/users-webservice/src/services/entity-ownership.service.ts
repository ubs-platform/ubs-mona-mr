import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import {
    ENTITY_OWNERSHIP_GROUP_REPOSITORY,
    ENTITY_OWNERSHIP_REPOSITORY,
    type IEntityOwnershipGroupModel as EntityOwnershipGroup,
    type IEntityOwnershipGroupRepository,
    type IEntityOwnershipModel as EntityOwnership,
    type IEntityOwnershipRepository,
    type OwnershipQuery,
} from '@ubs-platform/users-repository';
import { EntityOwnershipMapper } from '../mapper/entity-ownership.mapper';
import {
    Capability,
    EntityOwnershipDTO,
    EntityOwnershipGroupIdCheck,
    EntityOwnershipInsertCapabiltyDTO,
    EntityOwnershipSearch,
    EntityOwnershipUserCheck,
    EntityOwnershipUserSearch,
    EntityOwnershipUserSearchV2,
    hasCapabilityFromInnerArray,
    migrateFromStringToCapability,
    UserAuthBackendDTO,
    UserCapabilityDTO,
} from '@ubs-platform/users-common';
import { UserService } from './user.service';
import { Optional } from '@ubs-platform/crud-base-common/utils';
import { RawSearchResult, SearchResult } from '@ubs-platform/crud-base-common';

/** Sayfalı id aramasında tek seferde istenebilecek en fazla kayıt */
const MAX_ENTITY_ID_PAGE_SIZE = 100;

/**
 * Verilen alanlar boşsa BadRequestException fırlatır; sonrasında derleyici bu alanları dolu kabul eder.
 */
function requireFields<T extends object, K extends keyof T>(
    o: T,
    keys: K[],
    ctx: string,
): asserts o is T & { [P in K]-?: NonNullable<T[P]> } {
    const missing = keys.filter((k) => o?.[k] === undefined || o?.[k] === null || o?.[k] === '');
    if (missing.length) {
        throw new BadRequestException(`${ctx}: ${missing.map(String).join(', ')} zorunludur`);
    }
}

/** Override rolündeki (ADMIN olmayan) kullanıcıya verilen yetkiler */
const OVERRIDE_ROLE_CAPABILITIES = [Capability.VIEW, Capability.ADD, Capability.EDIT, Capability.DELETE];

@Injectable()
export class EntityOwnershipService {
    private readonly logger = new Logger(EntityOwnershipService.name, {
        timestamp: true,
    });

    readonly APPLY_TK_LOTUS_MIGRATIONS = process.env['APPLY_TK_LOTUS_MIGRATIONS'] === undefined || process.env['APPLY_TK_LOTUS_MIGRATIONS'] === 'true';

    constructor(
        @Inject(ENTITY_OWNERSHIP_REPOSITORY)
        private eoRepository: IEntityOwnershipRepository,
        @Inject(ENTITY_OWNERSHIP_GROUP_REPOSITORY)
        private eogRepository: IEntityOwnershipGroupRepository,
        private userService: UserService,
        private mapper: EntityOwnershipMapper,
    ) { }

    public async onModuleInit() {
        // Migrate old capability field to new capabilities array
        this.logger.log('Starting capability migration...');
        await this.migrateCapabilities();
        this.logger.log('Capability migration completed.');
    }

    private async migrateCapabilities() {
        const allEntities = await this.eoRepository.findWithLegacyCapabilities();
        for (const entity of allEntities) {
            let updated = false;
            for (const userCap of entity.userCapabilities) {
                if (userCap.capability && !userCap.capabilities?.length) {
                    userCap.capabilities = migrateFromStringToCapability(userCap.capability, this.APPLY_TK_LOTUS_MIGRATIONS);
                    userCap.capability = undefined;
                    updated = true;
                }
            }
            if (updated) {
                await this.eoRepository.save(entity);
                this.logger.log(
                    `Updated entity ${entity.entityGroup}/${entity.entityName}/${entity.entityId} to new capability structure.`,
                );
            }
        }
    }

    // ---------------------------------------------------------------------
    // Ortak sorgu katmanı (Search V2)
    // ---------------------------------------------------------------------

    /**
     * Tüm ownership aramalarının kullandığı tek sorgu.
     * - entityGroup / entityName / entityId: verilmişse birebir eşleşir.
     * - entityOwnershipGroupId: verilmişse ownership o gruba ait olmalıdır.
     * - userId: verilmişse kullanıcı ya ownership'te doğrudan istenen yetkiyle bulunmalı ya da ownership'in bağlı olduğu
     *   grupta, aynı üyelik kaydında, aynı entityGroup/entityName için istenen yetkiye sahip olmalıdır.
     *   entityOwnershipGroupId ile birlikte verilirse iki koşul VE ile bağlanır.
     * - requestedCapabilities yalnızca userId ile anlamlıdır; kullanıcı yoksa yetki "kimin için" sorusu cevapsız kalır.
     */
    private async buildQuery(
        s: EntityOwnershipUserSearchV2,
        excludeNullEntityId: boolean,
    ): Promise<OwnershipQuery> {
        const query: OwnershipQuery = {
            entityGroup: s.entityGroup,
            entityName: s.entityName,
            entityId: s.entityId,
            requireEntityId: excludeNullEntityId,
            entityOwnershipGroupId: s.entityOwnershipGroupId,
        };
        if (s.userId) {
            query.access = {
                userId: s.userId,
                requestedCapabilities: s.requestedCapabilities,
                viaGroupIds: await this.findAccessibleGroupIds(s),
            };
        }
        return query;
    }

    /** Kullanıcının bu entity türü için istenen yetkiye sahip olduğu grupların id'leri */
    private async findAccessibleGroupIds(s: EntityOwnershipUserSearchV2): Promise<string[]> {
        return this.eogRepository.findIdsWithMemberEntityCapability({
            userId: s.userId!,
            groupId: s.entityOwnershipGroupId,
            entityGroup: s.entityGroup,
            entityName: s.entityName,
            requestedCapabilities: s.requestedCapabilities,
        });
    }

    private async findOwnerships(
        s: EntityOwnershipUserSearchV2,
        excludeNullEntityId: boolean,
    ): Promise<EntityOwnership[]> {
        return this.eoRepository.findMany(await this.buildQuery(s, excludeNullEntityId));
    }

    /** Ownership kayıtlarını döner. entityGroup ve entityName zorunludur. */
    public async searchV2(s: EntityOwnershipUserSearchV2): Promise<EntityOwnershipDTO[]> {
        requireFields(s, ['entityGroup', 'entityName'], 'searchV2');
        const found = await this.findOwnerships(s, true);
        return found.map((a) => this.mapper.toDto(a));
    }

    /** Yalnızca entityId'leri döner. entityGroup, entityName ve userId ya da entityOwnershipGroupId zorunludur. */
    public async searchEntityIdsV2(s: EntityOwnershipUserSearchV2): Promise<string[]> {
        this.validateEntityIdSearch(s, 'searchEntityIdsV2');
        return this.eoRepository.findEntityIds(await this.buildQuery(s, true));
    }

    /**
     * searchEntityIdsV2'nin sayfalı hâli. Sıralama en yeni ownership önce (_id azalan) olacak şekilde sabittir;
     * böylece sayfalar arasında kayma olmaz. page 0'dan başlar, size 1..MAX_ENTITY_ID_PAGE_SIZE aralığındadır.
     */
    public async searchEntityIdsPagedV2(s: EntityOwnershipUserSearchV2): Promise<SearchResult<string>> {
        this.validateEntityIdSearch(s, 'searchEntityIdsPagedV2');
        const page = Number(s.page);
        const size = Number(s.size);
        if (!Number.isInteger(page) || page < 0) {
            throw new BadRequestException('searchEntityIdsPagedV2: page 0 veya daha büyük bir tam sayı olmalıdır');
        }
        if (!Number.isInteger(size) || size < 1 || size > MAX_ENTITY_ID_PAGE_SIZE) {
            throw new BadRequestException(
                `searchEntityIdsPagedV2: size 1 ile ${MAX_ENTITY_ID_PAGE_SIZE} arasında bir tam sayı olmalıdır`,
            );
        }
        const { ids, total } = await this.eoRepository.findEntityIdsPage(
            await this.buildQuery(s, true),
            page,
            size,
        );
        const maxPagesIndex = Math.max(Math.ceil(total / size) - 1, 0);
        return new RawSearchResult(
            ids,
            page,
            size,
            total,
            maxPagesIndex,
            page >= maxPagesIndex,
            page === 0,
        );
    }

    private validateEntityIdSearch(
        s: EntityOwnershipUserSearchV2,
        ctx: string,
    ): asserts s is EntityOwnershipUserSearchV2 & { entityGroup: string; entityName: string } {
        requireFields(s, ['entityGroup', 'entityName'], ctx);
        if (!s.userId && !s.entityOwnershipGroupId) {
            throw new BadRequestException(`${ctx}: userId veya entityOwnershipGroupId zorunludur`);
        }
    }

    /**
     * Tek bir varlık için kullanıcının yetkisini döner (yoksa null).
     * Sıra: ownership'teki doğrudan yetki -> bağlı grup -> (roleOverride ise) override rolleri.
     * entityGroup, entityName, entityId ve userId zorunludur.
     */
    public async findUserCapabilityV2(
        s: EntityOwnershipUserSearchV2,
        options: { roleOverride: boolean },
    ): Promise<Optional<UserCapabilityDTO>> {
        requireFields(s, ['entityGroup', 'entityName', 'entityId', 'userId'], 'findUserCapabilityV2');

        const ownership = await this.eoRepository.findOneByIdentity({
            entityGroup: s.entityGroup,
            entityName: s.entityName,
            entityId: String(s.entityId),
        });
        if (!ownership) return null;
        if (s.entityOwnershipGroupId && ownership.entityOwnershipGroupId !== s.entityOwnershipGroupId) return null;

        const direct = this.findUserCapabilityInEntity(ownership, s.userId, s.requestedCapabilities);
        if (direct) return direct;

        const group = await this.eogRepository.findByIdOrNull(ownership.entityOwnershipGroupId);

        const fromGroup = this.findUserCapabilityInGroup(group, s);
        if (fromGroup) return fromGroup;

        if (!options.roleOverride) return null;
        // TODO(overriderRoles): Tasarım tekrar düşünülecek.
        // - Amaç: ownership'i olmayan ama önemli rolü olan kullanıcıların (ör. moderatör) override edebilmesi.
        //   ADMIN kontrolü çoğu serviste zaten ilk kontrol olarak yapılıyor; buradaki ADMIN dalı büyük ölçüde tekrar.
        // - Alternatif: rol yetkilerini ownership kayıtlarına gömmek yerine ayrı bir tabloda
        //   (role, entityGroup, entityName, capabilities) tutup buradan vermek. Böylece her kayıtta overriderRoles taşınmaz
        //   ve moderatör gibi roller entity türü bazında, sabit VIEW/ADD/EDIT/DELETE seti yerine net yetkiyle tanımlanır.
        // - Mevcut hata: `[]` truthy olduğu için grubun overriderRoles'una hiç düşülmüyor. Düzeltilirse erişim GENİŞLER,
        //   bu yüzden karar verilene kadar önceki davranış korundu.
        const roleOverrides = ownership.overriderRoles || group?.overriderRoles;
        return this.checkRoleOverride(roleOverrides ?? [], s.userId, s.requestedCapabilities);
    }

    private findUserCapabilityInEntity(
        entityOwnership: EntityOwnership,
        userId: string,
        requestedCapabilities?: number[][],
    ): Optional<UserCapabilityDTO> {
        const found = entityOwnership.userCapabilities?.find(
            (uc) => uc.userId === userId && hasCapabilityFromInnerArray(uc.capabilities ?? [], requestedCapabilities),
        );
        return found ? { userId: found.userId!, capabilities: found.capabilities } : null;
    }

    private findUserCapabilityInGroup(
        group: Optional<EntityOwnershipGroup>,
        s: EntityOwnershipUserSearchV2,
    ): Optional<UserCapabilityDTO> {
        for (const uc of group?.userCapabilities ?? []) {
            if (!uc.userId || uc.userId !== s.userId) continue;
            const match = uc.entityCapabilities?.find(
                (ec) =>
                    ec.entityGroup === s.entityGroup &&
                    ec.entityName === s.entityName &&
                    hasCapabilityFromInnerArray(ec.capabilities ?? [], s.requestedCapabilities),
            );
            if (match) return { userId: uc.userId, capabilities: match.capabilities };
        }
        return null;
    }

    private async checkRoleOverride(
        roleOverrides: string[],
        userId: string,
        requestedCapabilities?: number[][],
    ): Promise<Optional<UserCapabilityDTO>> {
        if (!roleOverrides.length) return null;

        const user: Optional<UserAuthBackendDTO> = await this.userService.findUserAuthBackend(userId);
        if (!user?.roles?.length) return null;

        // Admin her şeyi override eder
        if (user.roles.includes('ADMIN')) {
            return { userId: user.id, capabilities: requestedCapabilities?.[0] ?? [] };
        }

        // Override rolü sabit yetki setini verir; istenen yetkiyi karşılamıyorsa erişim yoktur (ör. OWNER istendiyse).
        if (!user.roles.some((role) => roleOverrides.includes(role))) return null;
        return hasCapabilityFromInnerArray(OVERRIDE_ROLE_CAPABILITIES, requestedCapabilities)
            ? { userId: user.id, capabilities: [...OVERRIDE_ROLE_CAPABILITIES] }
            : null;
    }

    // ---------------------------------------------------------------------
    // Eski API'ler: message pattern'ler değişmesin diye V2'ye çeviren ince sarmalayıcılar
    // ---------------------------------------------------------------------

    /** check-ownership */
    public async findInsertedUserCapability(
        eo: EntityOwnershipUserCheck,
        checkRoleOverride: boolean,
    ): Promise<Optional<UserCapabilityDTO>> {
        return this.findUserCapabilityV2(
            {
                entityGroup: eo.entityGroup,
                entityName: eo.entityName,
                entityId: eo.entityId,
                userId: eo.userId,
                entityOwnershipGroupId: eo.entityOwnershipGroupId,
                requestedCapabilities: eo.requestedCapabilities,
            },
            { roleOverride: checkRoleOverride },
        );
    }

    /** search-ownership: kullanıcı filtresi olmadan kimlik ile arama */
    public async search(sk: EntityOwnershipSearch): Promise<EntityOwnershipDTO[]> {
        requireFields(sk, ['entityGroup', 'entityName'], 'search');
        const found = await this.findOwnerships(
            { entityGroup: sk.entityGroup, entityName: sk.entityName, entityId: sk.entityId },
            false,
        );
        return found.map((a) => this.mapper.toDto(a));
    }

    /** search-ownership-user */
    async searchByUser(eo: EntityOwnershipUserSearch): Promise<EntityOwnershipDTO[]> {
        requireFields(eo, ['userId'], 'searchByUser');
        return this.searchV2(this.fromUserSearch(eo));
    }

    /**
     * search-entity-ids-by-user: page ve size ikisi de verilirse SearchResult<string>, aksi hâlde tüm id'ler (string[]).
     */
    async searchEntityIdsByUser(eo: EntityOwnershipUserSearch): Promise<string[] | SearchResult<string>> {
        requireFields(eo, ['userId'], 'searchEntityIdsByUser');
        if (eo.page != null && eo.size != null) {
            return this.searchEntityIdsPagedV2({ ...this.fromUserSearch(eo), page: eo.page, size: eo.size });
        }
        return this.searchEntityIdsV2(this.fromUserSearch(eo));
    }

    /**
     * search-ownership-by-eog-id: grubun bu türdeki tüm varlıkları.
     * Kullanıcı kontrolü yapmaz; çağıran taraf grup üyeliğini doğrulamış olmalıdır.
     */
    async searchByEntityIdsByEogroup(eo: EntityOwnershipGroupIdCheck): Promise<string[]> {
        requireFields(eo, ['entityOwnershipGroupId'], 'searchByEntityIdsByEogroup');
        return this.searchEntityIdsV2({
            entityGroup: eo.entityGroup,
            entityName: eo.entityName,
            entityOwnershipGroupId: eo.entityOwnershipGroupId,
        });
    }

    async hasOwnershipsByEogId(eogId: string): Promise<boolean> {
        return this.eoRepository.existsForGroup(eogId);
    }

    private fromUserSearch(eo: EntityOwnershipUserSearch): EntityOwnershipUserSearchV2 {
        return {
            entityGroup: eo.entityGroup,
            entityName: eo.entityName,
            userId: eo.userId,
            entityOwnershipGroupId: eo.entityOwnershipGroupId,
            requestedCapabilities: eo.requestedCapabilities,
        };
    }

    // ---------------------------------------------------------------------
    // Yazma işlemleri
    // ---------------------------------------------------------------------

    async ensureTeamOwnership(dto: EntityOwnershipDTO): Promise<void> {
        if (!dto.entityGroup || !dto.entityName || !dto.entityId || !dto.entityOwnershipGroupId || dto.userCapabilities?.length) {
            throw new BadRequestException('A team and an entity identity are required');
        }
        const identity = { entityGroup: dto.entityGroup, entityName: dto.entityName, entityId: dto.entityId };
        await this.eoRepository.insertIfMissing(identity, {
            entityOwnershipGroupId: dto.entityOwnershipGroupId,
            userCapabilities: [], overriderRoles: dto.overriderRoles,
        });
        const ownership = await this.eoRepository.findOneByIdentity(identity);
        if (!ownership || ownership.entityOwnershipGroupId !== dto.entityOwnershipGroupId || ownership.userCapabilities.length) {
            throw new ConflictException('Entity already has a different owner');
        }
    }

    public async edit(eoDto: EntityOwnershipDTO): Promise<void> {
        this.logger.debug('EO EDIT', eoDto.entityGroup, eoDto.entityId, eoDto.entityName);
        const entity = await this.eoRepository.findOneByIdentity(this.identityOf(eoDto));
        if (!entity) {
            throw new Error('EntityOwnership not found for edit.');
        }
        this.mapper.toEntityEditWithMembers(entity, eoDto);
        await this.eoRepository.save(entity);
    }

    async insert(eoDto: EntityOwnershipDTO): Promise<void> {
        this.logger.debug('EO INSERT', eoDto.entityGroup, eoDto.entityId, eoDto.entityName);
        const existing = await this.eoRepository.findOneByIdentity(this.identityOf(eoDto));
        let entity;
        if (existing) {
            entity = existing;
            this.mapper.toEntityEdit(entity, eoDto);
        } else {
            entity = this.mapper.toEntity(eoDto);
        }
        await this.eoRepository.save(entity);
    }

    /**
     * Kullanıcının ownership'teki doğrudan kaydını günceller, yoksa ekler.
     * (Önceden grup/override üzerinden erişimi olan kullanıcı "zaten var" sanılıp eklenmiyordu.)
     */
    public async insertUserCapability(oe: EntityOwnershipInsertCapabiltyDTO): Promise<void> {
        requireFields(oe, ['entityGroup', 'entityName', 'entityId', 'userId'], 'insertUserCapability');
        const identity = this.identityOf(oe);

        const found = await this.eoRepository.setUserCapabilities(identity, oe.userId, oe.capabilities);
        if (!found) {
            this.logger.warn('User capability eklenemedi (ownership bulunamadı):', identity);
        }
    }

    /**
     * Kullanıcının bu ownership'teki doğrudan kaydını tamamen siler.
     * NOT: requestedCapabilities (ör. lotus'un [[LIBRARY]] çağrısı) şu an dikkate alınmıyor; kullanıcının tüm yetkileri
     * kaldırılır. Bugün bir kullanıcının tek yetkisi olduğu için (LIBRARY ile EDIT bir arada olmuyor) sorun yaratmıyor.
     * Birden fazla yetki bir arada tutulmaya başlanırsa burası yalnızca istenen yetkileri $pull edecek şekilde değişmeli.
     */
    public async removeUserCapability(eo: EntityOwnershipUserCheck): Promise<void> {
        requireFields(eo, ['entityGroup', 'entityName', 'entityId', 'userId'], 'removeUserCapability');
        await this.eoRepository.removeUser(this.identityOf(eo), eo.userId);
    }

    public async deleteOwnership(sk: EntityOwnershipSearch): Promise<void> {
        requireFields(sk, ['entityGroup', 'entityName', 'entityId'], 'deleteOwnership');
        await this.eoRepository.deleteByIdentity(this.identityOf(sk));
    }

    private identityOf(o: { entityGroup?: string; entityName?: string; entityId?: string }) {
        return { entityGroup: o.entityGroup, entityName: o.entityName, entityId: o.entityId };
    }
}
