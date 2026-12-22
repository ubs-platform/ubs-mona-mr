import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IApiKeyModel } from '@ubs-platform/users-repository';

@Schema()
export class ApiKey implements IApiKeyModel {
    _id?: any;

    @Prop({ required: true, type: String })
    userId!: string;

    @Prop({ required: true, type: String })
    name!: string;

    @Prop({ required: true, type: String })
    keyPrefix!: string;

    @Prop({ required: true, type: String })
    keyHash!: string;

    @Prop({ required: true, type: [String] })
    scopes!: string[];

    @Prop({ required: true, type: String })
    createdByUserId!: string;

    @Prop({ required: true, type: Date })
    createdAt!: Date;

    @Prop({ type: Date })
    expiresAt?: Date;

    @Prop({ type: Date })
    lastUsedAt?: Date;

    @Prop({ type: Date })
    revokedAt?: Date;
}

export const ApiKeySchema = SchemaFactory.createForClass(ApiKey);
ApiKeySchema.index({ keyHash: 1 }, { unique: true });
ApiKeySchema.index({ userId: 1 });
