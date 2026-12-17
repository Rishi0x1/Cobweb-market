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

## Run it with Docker

You need Docker with Docker Compose.

```
docker compose up --build
```

Open http://127.0.0.1:3000. Press Ctrl+C to stop it.

## Settings

| Variable | Default     | What it does                    |
| -------- | ----------- | ------------------------------- |
| `HOST`   | `127.0.0.1` | The address the server listens on |
| `PORT`   | `3000`      | The port the server listens on  |

Keep `HOST` at `127.0.0.1` when running with npm. Inside Docker it is set to
`0.0.0.0`, and docker-compose only publishes the port on `127.0.0.1`.
