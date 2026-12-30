import { QueryFailedError } from 'typeorm';

/** Whether a write failed because of a unique index. */
export function isDuplicateKeyError(error: unknown): boolean {
    return (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string })?.code === 'ER_DUP_ENTRY'
    );
}
