export type UbsDatabaseDriver = 'mongo' | 'mariadb' | 'mysql';

/**
 * The database of the UBS services, from `UBS_DB_DRIVER`. Mongo when unset, so
 * existing deployments keep working. Read while modules are being imported:
 * the variable must be set before the process starts.
 */
export function ubsDatabaseDriver(): UbsDatabaseDriver {
    const driver = process.env.UBS_DB_DRIVER || 'mongo';
    if (driver !== 'mongo' && driver !== 'mariadb' && driver !== 'mysql') {
        throw new Error(
            `UBS_DB_DRIVER must be "mongo", "mariadb" or "mysql", not "${driver}"`,
        );
    }
    return driver;
}

/**
 * Picks the entity module of a service for the configured database. Factories
 * keep the other one from registering anything.
 */
export function selectEntityModule<MONGO, SQL>(modules: {
    mongo: () => MONGO;
    sql: () => SQL;
}): MONGO | SQL {
    return ubsDatabaseDriver() === 'mongo' ? modules.mongo() : modules.sql();
}
