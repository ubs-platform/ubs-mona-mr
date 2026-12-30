import { FindOperator, Like } from 'typeorm';

/** Matches columns containing `text` literally; `%` and `_` are not wildcards. */
export function likeContains(text: unknown): FindOperator<string> {
    return Like(`%${String(text).replace(/[\\%_]/g, '\\$&')}%`);
}
