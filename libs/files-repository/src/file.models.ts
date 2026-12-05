/** A resized copy of an image, cached on the file. */
export interface IScaledImage {
    width: number;
    file?: Buffer | { buffer: any } | null;
    /** The original is not wider than `width`; serve it instead. */
    useSame: boolean;
}

export interface IFileModel {
    _id?: any;
    file: Buffer;
    /** Unique together with `category`. */
    name: string;
    category: string;
    mimeType: string;
    length: number;
    date: Date;
    lastFetch: Date;
    userId: string;
    /** Volatile files are deleted after `expireAt`. */
    volatile: boolean;
    needAuthorizationAtView: boolean;
    expireAt: Date;
    scaledImages: IScaledImage[];
}

/** Where the owning service of a file category can be reached. */
export interface IEntityPropertyModel {
    _id?: any;
    category: string;
    serviceTcpHost: string;
    serviceTcpPort: string;
}
