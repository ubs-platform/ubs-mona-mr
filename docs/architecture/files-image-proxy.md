# Files External Image Proxy

`POST .../proxy-url` (file controller) with `{ url, category? }` downloads an external image, stores it under `category` (default `GENERAL`), and returns `{ category, name }`. The name is the first 40 hex characters of SHA-256(url), so a URL is downloaded once.

## Address Restrictions (SSRF)

The files service itself makes the outbound request, so nginx cannot filter its target: the URL is request data, not the route. `safeFetchImage` (`libs/files-webservice/src/service/safe-image-fetch.ts`) enforces:

- Only `http:` and `https:` URLs without credentials.
- The address is checked **after DNS resolution** on every connection, including every redirect. A host name is refused if any of its addresses is internal, so names pointing to internal services and DNS rebinding do not work. Literal IPs are checked directly; the URL parser normalizes forms such as `2130706433` or `0x7f.1` to `127.0.0.1` first.
- Refused ranges: `0.0.0.0/8`, `10/8`, `100.64/10` (CGNAT), `127/8`, `169.254/16` (cloud metadata), `172.16/12`, `192.168/16`, `192.0.0/24`, documentation and benchmark ranges, multicast and reserved (`224/4`, `240/4`); IPv6 `::`, `::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`, `64:ff9b::/96` (NAT64), `100::/64`, `2001:db8::/32`. IPv4-mapped IPv6 addresses use the IPv4 rules.
- At most 3 redirects and 10 seconds for the whole download.

This only concerns outgoing proxy requests. Services listening on `0.0.0.0` inside containers are unaffected.

## Size and Format

- The response must have an `image/*` content type.
- The body is streamed and aborted once it exceeds the limit: 5 MB for GIF (stored as is), 20 MB for other images, which are then resized to at most 2048 px, converted to WebP, and must be at most 5 MB.

## Errors

`400` with `invalid-proxy-url` (bad scheme, credentials, internal literal IP), `proxy-fetch-failed` (DNS refusal, network error, non-2xx status, too many redirects, timeout), `not-an-image`, or `image-too-large`.
