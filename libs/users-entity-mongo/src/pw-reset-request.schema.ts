import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IPwResetRequestModel } from '@ubs-platform/users-repository';
import { randomUUID } from 'crypto';

@Schema()
export class PwResetRequest implements IPwResetRequestModel {
  @Prop({
    type: String,
    default: function genUUID() {
      return randomUUID();
    },
  })
  _id!: string;

  @Prop({ required: true })
  userId!: string;

  @Prop({ required: true })
  expireAfter!: Date;
}

export const PwResetRequestSchema =
  SchemaFactory.createForClass(PwResetRequest);
