import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IEmailChangeRequestModel } from '@ubs-platform/users-repository';

@Schema()
export class EmailChangeRequest implements IEmailChangeRequestModel {
  _id?: any;

  @Prop()
  userId!: string;
  @Prop()
  newEmail!: string;
  @Prop()
  code!: string;
  @Prop()
  expireAfter!: Date;
}

export type EmailChangeRequestDocument = EmailChangeRequest & Document;
export const EmailChangeRequestSchema =
  SchemaFactory.createForClass(EmailChangeRequest);
