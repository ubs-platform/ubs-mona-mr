import { IEntityPropertyModel } from './file.models';

export const ENTITY_PROPERTY_REPOSITORY = 'FILES_ENTITY_PROPERTY_REPOSITORY';

export interface IEntityPropertyRepository {
    findByCategory(category: string): Promise<IEntityPropertyModel | null>;
    /** Unsaved, empty entity property. */
    newModel(): IEntityPropertyModel;
    /** Saves a model obtained from this repository. */
    save(model: IEntityPropertyModel): Promise<IEntityPropertyModel>;
}
