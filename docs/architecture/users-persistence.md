# Users Service Persistence

## Modules

- `libs/users-repository` owns the database-independent model interfaces, the repository interfaces with their injection tokens, and `UniqueConstraintError`.
- `libs/users-entity-mongo` owns the Mongo schemas, the Mongo repository implementations (all Mongo queries of the users service live here), and `UsersEntityMongoModule`, which binds the implementations to the tokens and exports only the tokens.
- `libs/users-entity-sql` does the same for MariaDB and MySQL.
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

- Usernames and e-mail addresses are stored in lower case. Convert them before a lookup or a uniqueness check.
- In SQL the primary e-mail is unique in the database as well; Mongo only has the check in the service.
- SQL repositories build conditions with `exactly`, `isUuid` and `exceptId`: TypeORM ignores an `undefined` condition and would return the first user.
- `save(model)` accepts only models obtained from the same repository (`newModel`, `find*`).
- Ownership searches are described by `OwnershipQuery`. The service first resolves the groups through which the user has access (`findIdsWithMemberEntityCapability`) and passes them as `access.viaGroupIds`. In `requestedCapabilities`, an empty inner list means "any capability".
- Atomic operations stay atomic in every implementation: `insertIfMissing` (concurrent inserts of the same identity are not errors), `setUserCapabilities`, `incrementLinkAttempt`, `incrementTokenVersion`, and `saveMembersIfUnchanged`, which writes group members only if the group was not changed since it was loaded.
- A group save that reuses a creation key throws `UniqueConstraintError`; `createGroup` then returns the concurrently created group.

## Ownerships and Groups in SQL

- `ubs_entity_ownership` and `ubs_entity_ownership_group` have their users and members in `ubs_entity_ownership_user` and `ubs_entity_ownership_group_member`. Write those rows only while the owning row is locked, in a transaction.
- `membersVersion` of a group replaces Mongo's `__v`: it grows with every member change, and `saveMembersIfUnchanged` checks it. `save` can add members to a group that changed in the meantime, but not edit or remove them.
- Adding the same user twice in parallel results in one row; Mongo can store it twice.
- The deprecated string capabilities do not exist in SQL. Data copied from Mongo must have been migrated there first, which the users service does at every start.
- Columns that join to a generated id use `OWNER_ID`. With another collation MySQL cannot use the primary key.

## Usernames

`isUsernameAllowed` in `users-common` refuses new usernames that contain `@` or end with a mail provider (`gmail`, `.gmail.com`), because people can sign in with either a username or an e-mail address. It applies to registration, external sign-up and the admin forms. Existing accounts and pending registrations keep their names, and the initial admin may have any name.

## Tests

`users.persistence.spec.ts` and `ownership.persistence.spec.ts` run the same tests on MariaDB, MySQL and Mongo. Set `UBS_TEST_MARIADB_URL`, `UBS_TEST_MYSQL_URL` and `UBS_TEST_MONGO_URL` to disposable databases; the tests delete all users and ownerships in them.
