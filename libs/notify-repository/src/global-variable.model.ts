/**
 * Persisted shape of a global (translatable) variable.
 *
 * `values` is declared as an array for compatibility with the existing DTO,
 * but is stored and read as a `{ [language]: value }` map.
 */
export interface IGlobalVariableModel {
    _id: string;
    name: string;
    values: Array<{ language: string; value: string }>;
}
