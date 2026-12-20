# Cobweb Market

> **Warning: this app is intentionally vulnerable.**
> Run it only on your own computer or in a private GitHub Codespace.
> Never deploy it to a public server or expose it to a network you share.

Cobweb Market is an online marketplace built for practising web security.
It's still being built: right now it shows a single page.

## Run it with npm

You need Node.js 24 or newer.

```
npm install
npm run dev
```

Open http://127.0.0.1:3000. The server restarts on its own when you change a file.

To run it without auto-restart, use `npm start`.

The first start creates the database in `data/cobweb.db` with sample data and
prints the sample logins. To wipe everything and start again:

```
npm run seed
```

### The admin bot

Some challenges need a victim: a headless browser that visits pages as the
admin. With Docker it starts on its own. Without Docker, install it once
(this downloads Chromium, about 150 MB):

```
npm run bot:install
```

Then run it in a second terminal, next to `npm run dev`:

```
npm run bot
```

### The internal services

The SSRF challenge needs two fake internal services: a stock service with an
admin area, and an image CDN. With Docker they start on their own and are only
reachable from inside Docker's private lab network. Without Docker, run them in
another terminal (they need no install):

```
npm run lab
```

With npm they listen on `127.0.0.1`, so you could open them directly in your
browser. Don't: the challenge is to reach them through the shop.

## Run it with Docker

You need Docker with Docker Compose.

```
docker compose up --build
```

Open http://127.0.0.1:3000. Press Ctrl+C to stop it.

The database is kept in a Docker volume, so it survives rebuilds. To reset it
while the app is running:

```
docker compose exec app npm run seed
```

To delete the volume and everything in it, run `docker compose down -v`.

## Settings

| Variable | Default     | What it does                    |
| -------- | ----------- | ------------------------------- |
| `HOST`   | `127.0.0.1` | The address the server listens on |
| `PORT`   | `3000`      | The port the server listens on  |
| `DB_PATH` | `data/cobweb.db` | Where the SQLite database file is kept |
| `UPLOADS_DIR` | `uploads` | Where uploaded avatars are kept |
| `BOT_URL` | `http://127.0.0.1:4000` | Where the app sends the admin bot its jobs |
| `INTERNAL_API_URL` | `http://127.0.0.1:4100` | Where the app hands the SSRF flag to the internal stock service |
| `IMAGE_CDN_ORIGIN` | `http://127.0.0.1:4101` | The only place the secure avatar import may fetch from |
| `LAB_ALLOWED_CIDRS` | `127.0.0.0/8,::1/128` | The addresses the lab guard lets the app connect to. 169.254.0.0/16 is always refused |
| `JWT_SECRET` | generated | The key that signs login tokens. At least 32 characters. If unset, a random one is created on first start and saved in `data/jwt-secret` |

Keep `HOST` at `127.0.0.1` when running with npm. Inside Docker it is set to
`0.0.0.0`, and docker-compose only publishes the port on `127.0.0.1`.
