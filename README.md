# Cobweb Market

> **Warning: this app is intentionally vulnerable.**
> Run it only on your own computer or in a private GitHub Codespace.
> Never deploy it to a public server or expose it to a network you share.

Cobweb Market is a small online shop for spider enthusiasts, full of
deliberate security holes. It's built for practising web application
security: find the bugs, capture the flags, then switch each bug to its
secure version and watch your attack fail.

- **11 challenges** from beginner to hard: access control, SQL injection,
  XSS, file uploads, JWTs, SSRF, race conditions and prototype pollution.
- **Every challenge has a vulnerable and a secure mode**, side by side in the
  code, marked with `// VULNERABLE:` and `// SECURE:` comments.
- **Random flags** in the format `COBWEB{...}`, generated on each install, so
  nobody can copy them from the source code.
- **An admin bot**, a headless browser that visits pages as the admin, so
  XSS challenges have a real victim.
- **Lab guards** that stay on in every mode, so even the vulnerable app can't
  reach the internet or run code on your machine.

## Quick start

### With Docker (recommended)

You need [Docker](https://docs.docker.com/get-docker/) with Docker Compose.

```
git clone https://github.com/Rishi0x1/Cobweb-market.git
cd Cobweb-market
docker compose up --build
```

Open http://127.0.0.1:3000. Press Ctrl+C to stop it.

This starts the shop, the admin bot and the internal services for the SSRF
challenge. Only the shop is reachable from your computer, and only at
`127.0.0.1`.

To use the prebuilt images from GitHub's container registry instead of
building them yourself:

```
docker compose pull
docker compose up
```

### In GitHub Codespaces

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Rishi0x1/Cobweb-market)

When the Codespace has started, run `docker compose up --build` in its
terminal and open the forwarded port 3000.

**Keep the port private.** Codespaces makes forwarded ports private by
default, so only you can open them. Never change it to public.

### With npm

You need Node.js 24 or newer.

```
npm install
npm run dev
```

Open http://127.0.0.1:3000. Some challenges need extra helpers, each in its
own terminal:

| Command | What it runs | Needed for |
| ------- | ------------ | ---------- |
| `npm run bot:install` | Installs the admin bot and downloads Chromium (about 150 MB), once | The bot |
| `npm run bot` | The admin bot | The XSS and upload challenges |
| `npm run lab` | The fake internal services | The SSRF challenge |

## How to play

1. Open **Challenges** in the navigation bar. Each challenge has a short
   description and a difficulty from 1 (●○○○) to 4 (●●●●).
2. The first start prints sample logins in the terminal. You can also sign up.
3. Find a flag, `COBWEB{...}`, and submit it on the **Scoreboard**.
4. Switch the challenge to **secure** on the Challenges page and try your
   attack again. It should fail. Then read both versions in the code.

Useful tools: your browser's DevTools, and
[Burp Suite Community Edition](https://portswigger.net/burp/communitydownload).
The **Catcher** page records any request sent to `/catcher/...`, for when you
need somewhere to send stolen data.

| Challenge | Category | Difficulty |
| --------- | -------- | ---------- |
| Hidden in plain sight | Information disclosure | ●○○○ |
| Order mix-up | Broken access control | ●○○○ |
| Search party | Injection | ●●○○ |
| Review bomb | Cross-site scripting | ●●○○ |
| Unsigned and delivered | Authentication | ●●○○ |
| Highlighter | Cross-site scripting | ●●●○ |
| Picture perfect | File upload | ●●●○ |
| Crack the seal | Authentication | ●●●○ |
| Long-distance relationship | Server-side request forgery | ●●●○ |
| Double dip | Business logic | ●●●○ |
| Inheritance | Prototype pollution | ●●●● |

**Spoilers:** [`solutions/vulnlearning.md`](solutions/vulnlearning.md) explains
every bug: the vulnerable code, why it happens, the exploit (hidden in a
collapsed section), the impact, and how to fix it in production. Try each
challenge first.

## Resetting

Reset the database (new flags, all challenges back to vulnerable, sample data
restored):

```
npm run seed                        # with npm
docker compose exec app npm run seed  # with Docker
```

The prototype pollution challenge changes the running server's memory. Use
the **Clean up prototype pollution** button on the Challenges page, or restart
the app.

With Docker, `docker compose down -v` deletes the database and uploads
volumes completely.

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

## Project layout

```
src/
  server.js          starts the server
  app.js             Express setup and middleware
  config/            the list of challenges
  db/                schema, connection and sample data
  middleware/        login checks, errors and challenge helpers
  routes/            one file per area of the shop
  views/             EJS templates
  public/            CSS and browser JavaScript
  lab-guard*.js      the always-on safety layers
services/
  bot/               the admin bot (Playwright and Chromium)
  internal-api/      the fake internal services for SSRF
solutions/           spoilers
```

## Contributing

Ideas, fixes and new challenges are welcome. Please open an issue first to
talk about a new challenge. Each one needs:

- an entry in `src/config/challenges.js`
- a vulnerable and a secure version behind `isVulnerable('<id>')`, marked
  with `// VULNERABLE:` and `// SECURE:` comments
- a flag placed with `getFlag('<id>')`, never written in the code
- an entry in `solutions/vulnlearning.md`

Challenges must never allow code execution on the server, and planted
"secrets" must look obviously fake. To report a bug in the lab's safety
layers, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
