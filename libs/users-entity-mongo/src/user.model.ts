import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { UserKind } from '@ubs-platform/users-common';
import type { IUserModel } from '@ubs-platform/users-repository';

@Schema()
export class User implements IUserModel {
    _id?: any;

    @Prop({ type: String, enum: ['HUMAN', 'SERVICE'], default: 'HUMAN' })
    kind?: UserKind;

    @Prop({
        unique: true,
        required: true,
    })
    username!: string;

    @Prop({
        required: false,
    })
    passwordEncyripted!: string;

    @Prop({
        required: true,
    })
    primaryEmail!: string;

    @Prop({
        required: true,
    })
    name!: string;

    @Prop({
        type: String,
        required: function (this: User) {
            return this.kind !== 'SERVICE';
        },
    })
    surname!: string;

    @Prop({ type: String })
    country!: string;

    @Prop({ type: String })
    state!: string;

    @Prop({ type: String })
    city!: string;

    @Prop({ type: String })
    district!: string;

    @Prop({ type: String })
    gender!: string;

    @Prop({ type: String })
    pronounce!: string;

    @Prop({ type: [String] })
    roles!: string[];

    @Prop({ type: [String] })
    webSites!: string[];

    @Prop({
        default: false,
    })
    active!: boolean;

    @Prop({
        default: false,
    })
    suspended!: boolean;

    @Prop({ type: String })
    suspendReason!: string;

    @Prop({ required: false, type: String })
    activationKey?: string;

    @Prop({ required: false, type: Date })
    activationExpireDate?: Date | null;

    @Prop({ type: String })
    localeCode!: string;

    /**
     * Session generation. Tokens carry it as the `tv` claim and are rejected
     * once it no longer matches, so bumping it revokes every issued token.
     */
    @Prop({ type: Number, default: 0 })
    tokenVersion!: number;
}

export type UserDoc = User & Document;
export const UserSchema = SchemaFactory.createForClass(User);
