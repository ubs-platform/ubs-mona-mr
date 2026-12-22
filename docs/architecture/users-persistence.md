# Users Service Persistence

## Modules

- `libs/users-repository` owns the database-independent model interfaces, the repository interfaces with their injection tokens, and `UniqueConstraintError`.
- `libs/users-entity-mongo` owns the Mongo schemas, the Mongo repository implementations (all Mongo queries of the users service live here), and `UsersEntityMongoModule`, which binds the implementations to the tokens and exports only the tokens.
- `libs/users-common` owns browser-safe DTOs.
- `libs/users-webservice` services and mappers inject repositories by token and must not import `mongoose`, `@nestjs/mongoose` or the entity library. Import repository interfaces with `import type` (or an inline `type` modifier): Rspack/SWC decorator metadata otherwise references the interface at runtime and the build fails.

## Repositories

| Token | Data |
|---|---|
| `USER_REPOSITORY` | Users, token version for session revocation |
| `USER_CANDIDATE_REPOSITORY` | Unactivated registrations |
| `EMAIL_CHANGE_REQUEST_REPOSITORY`, `PW_RESET_REQUEST_REPOSITORY` | Expiring requests |
| `USER_OAUTH_LINK_REPOSITORY`, `OAUTH_LOGIN_SESSION_REPOSITORY` | See `oauth-login.md` |
| `API_KEY_REPOSITORY` | API keys of service accounts, see `api-keys.md` |
| `ENTITY_OWNERSHIP_REPOSITORY` | Entity ownerships and direct user capabilities |
| `ENTITY_OWNERSHIP_GROUP_REPOSITORY`, `ENTITY_OWNERSHIP_GROUP_INVITATION_REPOSITORY` | Ownership groups (teams), members and invitations |

## Contracts

- `save(model)` accepts only models obtained from the same repository (`newModel`, `find*`).
- Ownership searches are described by `OwnershipQuery`. The service first resolves the groups through which the user has access (`findIdsWithMemberEntityCapability`) and passes them as `access.viaGroupIds`. In `requestedCapabilities`, an empty inner list means "any capability".
- Atomic operations stay atomic in every implementation: `insertIfMissing` (concurrent inserts of the same identity are not errors), `setUserCapabilities`, `incrementLinkAttempt`, `incrementTokenVersion`, and `saveMembersIfUnchanged`, which writes group members only if the group was not changed since it was loaded.
- A group save that reuses a creation key throws `UniqueConstraintError`; `createGroup` then returns the concurrently created group.
