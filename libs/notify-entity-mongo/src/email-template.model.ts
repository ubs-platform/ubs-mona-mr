import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IEmailTemplateModel } from '@ubs-platform/notify-repository';

@Schema()
export class EmailTemplate implements IEmailTemplateModel {
  _id: string;

  @Prop()
  htmlContent: string;

  @Prop({ unique: true })
  name: string;
}

export const EmailTemplateSchema = SchemaFactory.createForClass(EmailTemplate);
