# Small Chat Service — Plan

A tiny room-based chat backend. Redis is the only datastore (rolling message history per room), TypeScript API server, everything runs in Docker, and a manage script handles ops tasks like purging.

## Stack

- **Server:** Node.js + TypeScript + Express (small, boring, easy)
- **Storage:** Redis 7 (official image), one list per room
- **Runtime:** Docker Compose (two services: `api` and `redis`)
- **Manage script:** plain shell script (`manage.sh`) wrapping docker compose + redis-cli

## Redis data model

Rooms are created by an admin only (`POST /admin/room`). Posting or fetching a room that doesn't exist returns 404. Every new room is seeded with a system message: "you have successfully created a chatroom". On startup the server creates a default room, `helloworld` (configurable via `DEFAULT_ROOM`), if it doesn't already exist.

| Key | Type | Contents |
|---|---|---|
| `chat:room:<room>` | LIST | JSON-encoded messages, newest pushed with `LPUSH` |
| `chat:rooms` | SET | room names seen so far (for listing/purging) |

Each message stored as JSON:

```json
{
  "id": "uuid",
  "room": "general",
  "name": "billy",
  "message": "hello world",
  "imageLinks": ["https://example.com/cat.png"],
  "timestamp": 1754088000000
}
```

**Rolling behavior:** after each `LPUSH` we `LTRIM` the list to the last N messages (default `MAX_MESSAGES_PER_ROOM=500`, configurable via env). Old messages just fall off — that's the "rolling" part. No TTL on rooms; they only disappear via manual purge.

## API endpoints

### `GET /fetch-chat?room=<name>&limit=<n>&offset=<n>`

Returns the most recent messages for a room, **newest-first**. `limit` optional (default 50), `offset` optional (default 0) — pagination comes free from Redis `LRANGE`: since new messages are pushed to the head of the list, `offset=50&limit=50` gives you the next 50 going back in time. Unknown room returns 404.

```json
{ "room": "general", "messages": [ ...message objects... ] }
```

### `POST /new-message`

Body:

```json
{ "room": "general", "message": "hello", "name": "billy", "imageLinks": ["https://..."] }
```

- `room` and `message` required (non-empty strings, room name restricted to `[a-zA-Z0-9_-]`, max lengths enforced)
- `name` optional author field (max 32 chars); omitted = anonymous
- Posting to a room that hasn't been created by an admin returns 404
- `imageLinks` optional array; each entry must be a valid `http(s)` URL (external hosting only, we never store/proxy image bytes)
- Server assigns `id` (uuid) and `timestamp`
- Returns the created message object

### `POST /auth`

Body: `{ "password": "..." }` → returns `{ "ok": true }` or `{ "ok": false }`. Password comes from env (`ADMIN_PASSWORD`), compared with a constant-time check. Dead simple, as requested — no sessions/JWT for now (frontend can just remember the password and send it on admin calls).

### `POST /admin/room` (admin)

Password in `X-Admin-Password` header. Body: `{ "room": "general" }` — creates the room and seeds it with the system welcome message. 409 if it already exists.

### `DELETE /admin/message` (admin)

Password goes in the `X-Admin-Password` header. Body: `{ "room": "general", "id": "uuid" }` — finds the message in the room list by id and `LREM`s it. Wrong password → 401.

### `DELETE /admin/room` (admin)

Password in `X-Admin-Password` header. Body: `{ "room": "general" }` — nukes an entire room.

### `GET /health`

Pings Redis, returns 200/503. Used by Docker healthcheck.

## Auth model

Single shared admin password in env. Admin endpoints require it in the `X-Admin-Password` header. `/auth` exists purely so the frontend can verify a password before showing admin UI. Regular chat (fetch/post) is unauthenticated, but `/new-message` has a simple per-IP rate limit (30 messages/minute).

## Project layout

```
small-chat-service/
├── docker-compose.yml
├── Dockerfile              # multi-stage: build TS → slim runtime image
├── manage.sh               # ops wrapper
├── .env.example            # ADMIN_PASSWORD, MAX_MESSAGES_PER_ROOM, PORT, REDIS_URL
├── package.json / tsconfig.json
└── src/
    ├── index.ts            # express app + startup
    ├── redis.ts            # client + room helpers (push/trim/fetch/remove)
    ├── routes/
    │   ├── chat.ts         # fetch-chat, new-message
    │   ├── auth.ts         # auth
    │   └── admin.ts        # delete message / delete room
    └── validate.ts         # request body validation (zod)
```

## Docker

- `docker-compose.yml` with `redis` (with a volume so data survives restarts, `appendonly yes`) and `api` (built from Dockerfile, depends on redis healthcheck)
- Redis not exposed to the host by default (only the API talks to it); can expose 6379 for debugging via an override
- API exposed on `PORT` (default 3000)

## `manage.sh` commands

| Command | Does |
|---|---|
| `./manage.sh up` | build + start everything |
| `./manage.sh down` | stop everything |
| `./manage.sh logs [service]` | tail logs |
| `./manage.sh purge <room>` | delete one room's messages |
| `./manage.sh purge-all` | delete all chat keys (with a "type yes" confirm) |
| `./manage.sh rooms` | list known rooms + message counts |
| `./manage.sh redis-cli` | drop into redis-cli inside the container |

## Settled decisions

1. **Message order:** newest-first, with `offset`-based pagination via `LRANGE`.
2. **Room TTL:** none — manual purge only.
3. **Admin password transport:** `X-Admin-Password` header.
4. **Rate limiting:** per-IP limiter on `/new-message` (30/min).
5. **Usernames:** optional `name` field on messages.
6. **Limits:** 2000-char messages, 8 image links max.

## Running it

```bash
cp .env.example .env   # set ADMIN_PASSWORD
./manage.sh up         # build + start api and redis
curl "http://localhost:3000/fetch-chat?room=helloworld"
./chat.sh              # terminal chat client (edit vars at the top: API, ROOM, NAME)
```

`chat.sh` commands: type to send, `/room <name>` to switch, `/create <name>` to create a room (needs `ADMIN_PASSWORD`), `/fetch [n]` or an empty line to refresh, `/quit` to exit.
