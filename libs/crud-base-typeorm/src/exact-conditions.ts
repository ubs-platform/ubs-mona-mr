import { Equal, FindOperator, In, Not } from 'typeorm';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Whether the value can be the id of an SQL entity. */
export function isUuid(id: unknown): id is string {
    return typeof id === 'string' && UUID.test(id);
}

/**
 * Equals this text, or nothing at all when the value is not a string. TypeORM
 * ignores an undefined condition, which would match every row.
 */
export function exactly(value: unknown): FindOperator<string> {
    return typeof value === 'string' ? Equal(value) : In([]);
}

/** Every row except the one with this id; a malformed id excludes nothing. */
export function exceptId(id: unknown): { id?: FindOperator<string> } {
    return isUuid(id) ? { id: Not(Equal(id)) } : {};
}
