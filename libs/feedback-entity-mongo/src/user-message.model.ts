import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IUserMessageModel } from '@ubs-platform/feedback-repository';
import { FileMeta } from './filemeta';

@Schema()
export class UserMessage implements IUserMessageModel {
    _id: string;

    @Prop()
    firstName?: string;
    @Prop()
    lastName?: string;
    @Prop()
    email?: string;
    @Prop()
    phoneNumber?: string;
    @Prop()
    summary?: string;
    @Prop()
    message?: string;
    @Prop({ type: [FileMeta] })
    fileUrls?: FileMeta[];
    @Prop()
    type?: string;
    @Prop()
    creationDate?: Date;
    @Prop()
    status?: 'WAITING' | 'RESOLVED';
    @Prop()
    reply?: string;
    @Prop()
    relatedUrl?: string;
    @Prop()
    localeCode?: string;
    @Prop()
    ipAddress?: string;
}
export const UserMessageSchema = SchemaFactory.createForClass(UserMessage);
