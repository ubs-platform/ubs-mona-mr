/** Thrown by repositories when a save violates a unique constraint. */
export class UniqueConstraintError extends Error {
    constructor(
        message = 'Unique constraint violated',
        /** The underlying database error. */
        readonly cause?: unknown,
    ) {
        super(message);
        this.name = 'UniqueConstraintError';
    }
}
