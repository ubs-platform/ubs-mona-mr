# Files Service Persistence

- `libs/files-repository` owns the model interfaces (`IFileModel`, `IScaledImage`, `IEntityPropertyModel`), the repository interfaces and their tokens (`FILE_REPOSITORY`, `ENTITY_PROPERTY_REPOSITORY`).
- `libs/files-entity-mongo` owns the Mongo schemas and repository implementations; `FilesEntityMongoModule` exports only the tokens.
- `libs/files-webservice` services inject repositories by token and must not import `mongoose`; import repository interfaces with `import type` (or an inline `type` modifier).

- `libs/files-entity-sql` owns the MariaDB/MySQL implementation, chosen with `UBS_DB_DRIVER` (see `repository-layer.md`).

## MariaDB Storage

- `ubs_file` holds the metadata, `ubs_file_scaled_image` the available widths and `ubs_file_chunk` all bytes in pieces of 1 MB, so files are not limited by `max_allowed_packet` of the server. Deleting the file row deletes the rest.
- `save` writes only what changed since the model was loaded, and does not use TypeORM's `save`: the background `lastFetch` save would otherwise restore a file deleted in the meantime or overwrite a newer upload.
- `contentId` changes with the content; scaled images made from replaced content are dropped.
- New content is recognised by a different `file` buffer; do not change the bytes in place.

## Contracts

- A file is identified by `(category, name)`, which is unique.
- `save(model)` accepts only models obtained from the repository and persists the whole file, including `scaledImages`. Resized images are created while serving a file and are stored by the queued `lastFetch` save.
- `deleteOneByName` ignores the category; owning services that erase personal data use `deleteByCategoryAndName`.
- `deleteExpiredVolatile(now)` backs the daily cleanup of volatile files.
- Schema date defaults are functions, so `date`, `lastFetch` and the default `expireAt` are taken when a file is created.
- `uploadFile` rethrows persistence errors; a failed upload is no longer reported as complete.

See `files-image-proxy.md` for the external image proxy.
