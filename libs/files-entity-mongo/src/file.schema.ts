import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IFileModel, IScaledImage } from '@ubs-platform/files-repository';
export class ImageDataScaled implements IScaledImage {
    width: number;
    file?: Buffer | { buffer: any } | null;
    useSame: boolean = false;
}
@Schema()
export class FileModel implements IFileModel {
    _id?: any;
    @Prop(Buffer)
    file: Buffer;

    @Prop(String)
    name: string;

    @Prop(String)
    category: string;

    @Prop(String)
    mimeType: string;

    @Prop(Number)
    length: number;

    // Defaults are functions: `new Date()` here was evaluated once at startup.
    @Prop({
        type: Date,
        default: () => new Date(),
    })
    date: Date;

    @Prop({
        type: Date,
        default: () => new Date(),
    })
    lastFetch: Date;

    @Prop(String)
    userId: string;

    @Prop({ type: Boolean, default: false })
    volatile: boolean;

    @Prop({ type: Boolean, default: false })
    needAuthorizationAtView: boolean;

    @Prop({ type: Date, default: () => new Date(Date.now() + 3600000) })
    expireAt: Date;

    @Prop({ type: [ImageDataScaled], default: [] })
    scaledImages: ImageDataScaled[] = [];
}

export type FileDoc = FileModel & Document;
export const FileSchema = SchemaFactory.createForClass(FileModel);
// FileSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
FileSchema.index({ name: 1, category: 1 }, { unique: true });
