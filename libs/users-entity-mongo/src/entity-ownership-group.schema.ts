import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Capability } from '@ubs-platform/users-common';
import type {
    IEntityOwnershipGroupModel,
    IGroupUserCapability,
} from '@ubs-platform/users-repository';
import { EntityOwnershipGroupEntityCapability } from './entity-ownership-group-entity-capability';

export class GroupUserCapability implements IGroupUserCapability {
    userId?: string;
    /**
     * @deprecated string tabanlı capability alanı yerine orbitalGroupCapability alanı kullanılacak.
     */
    groupCapability?: string;
    groupCapabilities: Capability[] = [];
    userFullName?: string;
    entityCapabilities: EntityOwnershipGroupEntityCapability[] = [];

}

@Schema()
export class EntityOwnershipGroup implements IEntityOwnershipGroupModel {
    _id?: any;

    @Prop({ type: String, unique: true, sparse: true })
    creationKey?: string;

    @Prop({ type: String })
    creationFingerprint?: string;

    @Prop([GroupUserCapability])
    userCapabilities: GroupUserCapability[] = [];

    /**
     * Group name of the ownership group. Can be used for best reading
     */
    @Prop({ type: String })
    name?: string;

    @Prop({ type: String })
    description?: string;

    /**
     * List of roles that can override the ownership settings
     */
    @Prop({ type: [String], default: [] })
    overriderRoles?: string[] = [];

}

export type EntityOwnershipGroupDocument = EntityOwnershipGroup & Document;
export const EntityOwnershipGroupSchema =
    SchemaFactory.createForClass(EntityOwnershipGroup);
