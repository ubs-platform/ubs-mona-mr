# Superlama Chat

## Access

- Sessions belong to the users in `userParticipantsIds`. Sending to an existing session, listing its messages and obtaining a listen ticket require the current user to be a participant; otherwise the API answers `404 ChatSession`, without revealing whether the session exists.
- `GET realtime-chat/session/:id/listen` is an SSE stream. `EventSource` cannot send the JWT, so clients first call `POST realtime-chat/session/:id/listen-ticket` (JWT required) and pass the returned `ticket` as a query parameter. A missing, expired or foreign ticket gets `401 invalid-listen-ticket`.
- Tickets are stateless: an HMAC over the session id, user id and expiry (10 minutes), keyed by a value derived from `NX_SECRET_JWT`, so any instance can verify them. The ticket is checked when the stream opens; a reconnect after expiry needs a new ticket.

## Persistence

`superlama-repository` defines `CHAT_SESSION_REPOSITORY` and `CHAT_MESSAGE_REPOSITORY` (see `repository-layer.md`). Assistant messages store `assistantTargetMessageId`, the user message they answer.
