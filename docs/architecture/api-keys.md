# Service Accounts and API Keys

Automation (scripts, CI, integrations calling over HTTP) uses an API key that acts as a service account. Services in this platform talk over the message broker and do not need keys.

## Model

- A service account is a `User` with `kind: 'SERVICE'`, so entity ownership works on it unchanged. It has no password, cannot sign in, receives no mail, and cannot be edited through `_adm_/user`. Its e-mail is a placeholder under the reserved `.invalid` domain; keep it filled, because e-mail lookups would match a missing value.
- An `ApiKey` belongs to one service account. Several keys may be active at once, so a key can be replaced without downtime. Only a SHA-256 hash and a short recognisable prefix are stored. Revoked keys stay as an audit record.
- Inviting a service account (by its `username`) to an ownership group adds it immediately, since nobody can accept for it.

## Requests

Send `Authorization: Bearer ubs_...`. Endpoints reject keys unless they opt in:

```ts
@Post()
@ApiKeyAccess('postral.invoice:write') // replaces @UseGuards(JwtAuthGuard)
```

- Session tokens keep working on such endpoints and are not limited by the scope.
- A scope only opens the endpoint. Role and ownership checks still apply, so the account must also be given access to the entity. `ADMIN` is always removed from a key's roles.
- `{param}` in a scope is replaced by that route parameter in lower case: uploads need `file.{type}:write`, for example `file.postral_invoice:write`.
- Put `RolesGuard` above `@ApiKeyAccess`, so that it runs after authentication.
- Scopes are `resource:action`. The users service checks only their format; the service owning the endpoint defines them.

`ApiKeyStrategy` hashes the key and asks the users service through `user-by-api-key-hash`; the raw key never reaches the broker. Results are cached for one second, which bounds how long another users instance may accept a revoked key. Deploy the users service before services that use `@ApiKeyAccess`.

## Administration

`ADMIN` only, under `_adm_/service-account` (`/api/users/_adm_/service-account`):

| Request | Body | Effect |
|---|---|---|
| `GET /` | | List accounts |
| `POST /` | `{ name }` | Create an account |
| `PUT /:id/suspended` | `{ suspended }` | Disable or enable the account and all its keys |
| `GET /:id/api-key` | | List keys |
| `POST /:id/api-key` | `{ name, scopes, expiresAt? }` | Create a key; `key` is returned only here |
| `DELETE /:id/api-key/:keyId` | | Revoke a key |
