import type {
    IEntityOwnershipGroupInvitationModel,
    IEntityOwnershipGroupModel,
    IEntityOwnershipModel,
    IGroupEntityCapability,
    IGroupUserCapability,
    IUserCapability,
} from '@ubs-platform/users-repository';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm';
import {
    DATE,
    EXACT,
    GeneratedIdEntity,
    LIST,
    OWNER_ID,
    REFERENCE,
    STRINGS,
    TEXT,
} from './columns';

@Entity('ubs_entity_ownership')
// Three 255 character columns are just within the 3072 byte index limit.
@Index(['entityGroup', 'entityName', 'entityId'], { unique: true })
export class EntityOwnershipEntity
    extends GeneratedIdEntity
    implements IEntityOwnershipModel
{
    @Column({ ...EXACT, nullable: true })
    entityGroup?: string;

    @Column({ ...EXACT, nullable: true })
    entityName?: string;

    @Column({ ...EXACT, nullable: true })
    entityId?: string;

    @Index()
    @Column({ ...REFERENCE, nullable: true })
    entityOwnershipGroupId?: string;

    @Column(STRINGS)
    overriderRoles!: string[];

    @CreateDateColumn({ type: 'datetime', precision: 6 })
    createdAt!: Date;

    /** In `ubs_entity_ownership_user`; filled by the repository. */
    userCapabilities!: IUserCapability[];
}

/**
 * Rows are only written while the ownership row is locked. The generated id
 * keeps them in the order of the list.
 */
@Entity('ubs_entity_ownership_user')
@Index(['userId', 'ownershipId'])
export class EntityOwnershipUserEntity {
    @PrimaryGeneratedColumn()
    id!: number;

    @Index()
    @Column(OWNER_ID)
    ownershipId!: string;

    @Column({ ...REFERENCE, nullable: true })
    userId?: string;

    @Column(LIST)
    capabilities!: number[];
}

@Entity('ubs_entity_ownership_group')
export class EntityOwnershipGroupEntity
    extends GeneratedIdEntity
    implements IEntityOwnershipGroupModel
{
    @Column({ ...EXACT, length: 64, nullable: true, unique: true })
    creationKey?: string;

    @Column({ ...EXACT, length: 64, nullable: true })
    creationFingerprint?: string;

    @Column(TEXT)
    name?: string;

    @Column({ type: 'text', nullable: true })
    description?: string;

    @Column(STRINGS)
    overriderRoles!: string[];

    /** Increased whenever the members change. */
    @Column({ type: 'int', default: 0 })
    membersVersion!: number;

    @CreateDateColumn({ type: 'datetime', precision: 6 })
    createdAt!: Date;

    /** In `ubs_entity_ownership_group_member`; filled by the repository. */
    userCapabilities!: IGroupUserCapability[];
}

/** Rows are only written while the group row is locked. */
@Entity('ubs_entity_ownership_group_member')
@Index(['userId', 'groupId'])
export class EntityOwnershipGroupMemberEntity {
    @PrimaryGeneratedColumn()
    id!: number;

    @Index()
    @Column(OWNER_ID)
    groupId!: string;

    @Column({ ...REFERENCE, nullable: true })
    userId?: string;

    @Column(TEXT)
    userFullName?: string;

    @Column(LIST)
    groupCapabilities!: number[];

    @Column(LIST)
    entityCapabilities!: IGroupEntityCapability[];
}

@Entity('ubs_entity_ownership_group_invitation')
export class EntityOwnershipGroupInvitationEntity
    extends GeneratedIdEntity
    implements IEntityOwnershipGroupInvitationModel
{
    @Column(TEXT)
    invitedUserName!: string;

    @Index()
    @Column(REFERENCE)
    invitedUserId!: string;

    @Column(REFERENCE)
    invitedByUserId!: string;

    @Column(TEXT)
    invitedByUserName!: string;

    @Index()
    @Column(REFERENCE)
    entityOwnershipGroupId!: string;

    @Column(LIST)
    groupCapabilities!: number[];

    @Column(LIST)
    entityCapabilities!: IGroupEntityCapability[];

    @Column(DATE)
    createdAt!: Date;

    @Column(TEXT)
    eogName!: string;

    @Column({ type: 'text', nullable: true })
    eogDescription!: string;

    @Column(REFERENCE)
    eogId!: string;
}
