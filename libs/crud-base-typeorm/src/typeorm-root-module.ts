import type { DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ubsDatabaseDriver } from './database-driver';

/**
 * MariaDB or MySQL connection for the UBS applications. A host application that already
 * has a TypeORM connection (such as Postral) must not use this; it only needs
 * `autoLoadEntities: true` on its own connection.
 */
export function ubsTypeormRootModule(): DynamicModule {
    return TypeOrmModule.forRoot({
        type: ubsDatabaseDriver() === 'mysql' ? 'mysql' : 'mariadb',
        host: process.env.UBS_DB_HOST || 'localhost',
        port: parseInt(process.env.UBS_DB_PORT || '3306'),
        username: process.env.UBS_DB_USER || 'root',
        password: process.env.UBS_DB_PASSWORD || '',
        database: process.env.UBS_DB_NAME || 'ubs',
        autoLoadEntities: true,
        // TODO: replace with migrations before the first All In One release.
        synchronize: true,
        timezone: 'Z',
    });
}
