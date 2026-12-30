# Repository Layer

All database access of a service goes through repository interfaces, so a module can later move from Mongo to another database (for example MariaDB, as Postral uses) by adding an implementation.

## Layout per Service

| Library | Contents |
|---|---|
| `<service>-common` | Browser-safe DTOs only |
| `<service>-repository` | Database-independent model interfaces, repository interfaces, injection tokens |
| `<service>-entity-mongo` | Mongo schemas and repository implementations; its module exports only the tokens |
| `<service>-webservice` | Controllers and services; inject repositories by token, never import `mongoose`, `@nestjs/mongoose` or the entity library |

The MariaDB implementation goes in `<service>-entity-sql` and binds the same tokens.

## Choosing the Database

`UBS_DB_DRIVER` is `mongo` (default), `mariadb` or `mysql`. Each webservice module picks its entity module with `selectEntityModule` from `@ubs-platform/crud-base-typeorm`; a service without an SQL implementation keeps using Mongo. The variable is read while modules are imported, so it must be set before the process starts.

- UBS applications connect with `ubsTypeormRootModule()`: `UBS_DB_HOST`, `UBS_DB_PORT`, `UBS_DB_USER`, `UBS_DB_PASSWORD`, `UBS_DB_NAME`.
- An application with its own TypeORM connection, such as Postral, only sets `autoLoadEntities: true` on it. The entity library stays `EMBEDDED`.

## SQL Entities

- Tables are prefixed with `ubs_`, because they can share a database with Postral.
- Create the database with `utf8mb4`; older MariaDB versions default to latin1, which cannot store all text.
- The column is a generated uuid `id`; `_id` is an accessor for it, as the model interfaces are shared with Mongo.
- Extend `TypeormRepositoryWrap` for CRUD services. It ignores ids set on a model, because services copy them from client input and TypeORM's `save` would overwrite that row.
- The entity module is a `register()` method, not a static import list: `TypeOrmModule.forFeature` registers the entity even when Mongo is in use.
- Pass `defaultOrder` to `TypeormRepositoryWrap`: uuids have no meaningful order, while Mongo lists were in insertion order.
- Give identifier columns such as names the `utf8mb4_bin` collation; the default one treats `Brand` and `brand` as equal.
- Text search follows the MariaDB collation (case-insensitive by default); Mongo search is case-sensitive.
- `user-message.persistence.spec.ts` shows how to run one set of tests against both databases.
- `save` inserts new models and otherwise updates only the columns that changed since the model was loaded. An older copy therefore cannot undo a concurrent change, such as a revoked session, and saving a deleted record fails.

## Rules

- Import repository interfaces with `import type` (or an inline `type` modifier). Rspack/SWC decorator metadata otherwise references the interface at runtime and the build fails.
- `save(model)` accepts only models obtained from the same repository.
- Database-specific behavior stays in the implementation: query operators, optimistic locking by `__v`, duplicate-key error codes (repositories translate them to a `UniqueConstraintError` where callers depend on it), id validation.
- Atomic operations stay atomic in every implementation.

## Services

| Service | Repository library | Notes |
|---|---|---|
| feedback | `feedback-repository` | Also in MariaDB: `feedback-entity-sql` |
| notify | `notify-repository` | Also in MariaDB: `notify-entity-sql`, where variable names are unique and languages saved in parallel are all kept |
| greenhat | `greenhat-repository` | `greenhat-documentation-service.md` |
| social | `social-repository` | `comment-moderation.md` |
| users | `users-repository` | Also in MariaDB: `users-entity-sql`, without ownerships and groups. See `users-persistence.md` |
| files | `files-repository` | Also in MariaDB: `files-entity-sql`, see `files-persistence.md`, `files-image-proxy.md` |
| cscd | `cscd-repository` | One `CSCD_REPOSITORY` for country, subdivision and locality, linked by natural codes. Also in MariaDB: `cscd-entity-sql`. Countries are inserted last, because their presence means that the import is complete |
| superlama | `superlama-repository` | `superlama-chat.md` |
| ip-blocker | not migrated | Still injects Mongo models |
