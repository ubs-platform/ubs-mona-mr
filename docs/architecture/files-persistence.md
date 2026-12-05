# Files Service Persistence

- `libs/files-repository` owns the model interfaces (`IFileModel`, `IScaledImage`, `IEntityPropertyModel`), the repository interfaces and their tokens (`FILE_REPOSITORY`, `ENTITY_PROPERTY_REPOSITORY`).
- `libs/files-entity-mongo` owns the Mongo schemas and repository implementations; `FilesEntityMongoModule` exports only the tokens.
- `libs/files-webservice` services inject repositories by token and must not import `mongoose`; import repository interfaces with `import type` (or an inline `type` modifier).

## Contracts

- A file is identified by `(category, name)`, which is unique.
- `save(model)` accepts only models obtained from the repository and persists the whole file, including `scaledImages`. Resized images are created while serving a file and are stored by the queued `lastFetch` save.
- `deleteOneByName` ignores the category; owning services that erase personal data use `deleteByCategoryAndName`.
- `deleteExpiredVolatile(now)` backs the daily cleanup of volatile files.
- Schema date defaults are functions, so `date`, `lastFetch` and the default `expireAt` are taken when a file is created.
- `uploadFile` rethrows persistence errors; a failed upload is no longer reported as complete.

See `files-image-proxy.md` for the external image proxy.
