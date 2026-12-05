import { IFileModel } from './file.models';

export const FILE_REPOSITORY = 'FILES_FILE_REPOSITORY';

export interface IFileRepository {
    findByCategoryAndName(category: string, name: string): Promise<IFileModel | null>;
    /** Unsaved, empty file. */
    newModel(): IFileModel;
    /** Saves a model obtained from this repository, including `scaledImages`. */
    save(model: IFileModel): Promise<IFileModel>;
    /** Deletes one file with this name, in any category. */
    deleteOneByName(name: string): Promise<void>;
    /** Returns whether a file was deleted. */
    deleteByCategoryAndName(category: string, name: string): Promise<boolean>;
    /** Deletes volatile files that expired at or before `now`; returns the count. */
    deleteExpiredVolatile(now: Date): Promise<number>;
}
