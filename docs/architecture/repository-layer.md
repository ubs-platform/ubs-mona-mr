# Repository Layer

All database access of a service goes through repository interfaces, so a module can later move from Mongo to another database (for example MariaDB, as Postral uses) by adding an implementation.

## Layout per Service

| Library | Contents |
|---|---|
| `<service>-common` | Browser-safe DTOs only |
| `<service>-repository` | Database-independent model interfaces, repository interfaces, injection tokens |
| `<service>-entity-mongo` | Mongo schemas and repository implementations; its module exports only the tokens |
| `<service>-webservice` | Controllers and services; inject repositories by token, never import `mongoose`, `@nestjs/mongoose` or the entity library |

A future SQL implementation goes in `<service>-entity-sql` and binds the same tokens.

## Rules

- Import repository interfaces with `import type` (or an inline `type` modifier). Rspack/SWC decorator metadata otherwise references the interface at runtime and the build fails.
- `save(model)` accepts only models obtained from the same repository.
- Database-specific behavior stays in the implementation: query operators, optimistic locking by `__v`, duplicate-key error codes (repositories translate them to a `UniqueConstraintError` where callers depend on it), id validation.
- Atomic operations stay atomic in every implementation.

## Services

| Service | Repository library | Notes |
|---|---|---|
| feedback | `feedback-repository` | |
| notify | `notify-repository` | |
| greenhat | `greenhat-repository` | `greenhat-documentation-service.md` |
| social | `social-repository` | `comment-moderation.md` |
| users | `users-repository` | `users-persistence.md` |
| files | `files-repository` | `files-persistence.md`, `files-image-proxy.md` |
| cscd | `cscd-repository` | One `CSCD_REPOSITORY` for country, subdivision and locality, linked by natural codes |
| superlama | `superlama-repository` | `superlama-chat.md` |
| ip-blocker | not migrated | Still injects Mongo models |
