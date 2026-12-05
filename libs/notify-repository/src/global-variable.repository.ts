import { IGlobalVariableModel } from './global-variable.model';

/** Nest injection token for {@link IGlobalVariableRepository}. */
export const GLOBAL_VARIABLE_REPOSITORY = 'NOTIFY_GLOBAL_VARIABLE_REPOSITORY';

export interface IGlobalVariableRepository {
    findAll(): Promise<IGlobalVariableModel[]>;
    findById(id: string): Promise<IGlobalVariableModel | null>;
    findByName(name: string): Promise<IGlobalVariableModel | null>;

    /** Saves a new variable with the given name and values. */
    create(
        name: string,
        values: IGlobalVariableModel['values'],
    ): Promise<IGlobalVariableModel>;

    /** Renames a variable; null if it does not exist. */
    rename(id: string, name: string): Promise<IGlobalVariableModel | null>;

    /**
     * Sets one language value of the variable named `name`, creating the
     * variable when it does not exist yet.
     */
    setValue(
        name: string,
        language: string,
        value: string | undefined,
    ): Promise<IGlobalVariableModel>;
}
