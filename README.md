<p align="center">
  <img src="docs/banner.svg" alt="Cobweb Market: an intentionally vulnerable online shop for practising web security" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2F7D5B"></a>
  <img alt="Node.js 24 or newer" src="https://img.shields.io/badge/node-24%2B-6B4C8A?logo=nodedotjs&logoColor=white">
  <img alt="Runs with Docker Compose" src="https://img.shields.io/badge/docker-compose-2D1838?logo=docker&logoColor=white">
  <img alt="12 challenges" src="https://img.shields.io/badge/challenges-12-FFB627">
  <img alt="Intentionally vulnerable" src="https://img.shields.io/badge/intentionally-vulnerable-E0445B">
  <a href="https://github.com/Rishi0x1/Cobweb-market/actions/workflows/publish-images.yml"><img alt="Image build" src="https://github.com/Rishi0x1/Cobweb-market/actions/workflows/publish-images.yml/badge.svg"></a>
</p>

> [!WARNING]
> **This app is intentionally vulnerable.** Run it only on your own computer
> or in a private GitHub Codespace. Never deploy it to a public server or
> expose it to a network you share.

Cobweb Market looks and works like a real online shop, with products, reviews,
a cart, coupons and orders, but it's full of deliberate security holes. It's
built for practising web application security: find the bugs, capture the
flags, then switch each bug to its secure version and watch your attack fail.

<p align="center">
  <img src="docs/screenshots/home.png" alt="The Cobweb Market home page: a hero with a dewy spider web, delivery perks and illustrated product cards" width="100%">
</p>

## What's inside

**A shop that feels real**

- 15 illustrated products, each with its own picture
- Star ratings and customer reviews
- A cart with a live item badge in the header, coupons and order history
- Profiles with avatar upload, and saved settings
- Works on phones as well as laptops

**A lab built for learning**

- **12 challenges** from beginner to hard: access control, SQL injection,
  XSS, file uploads, JWTs, SSRF, race conditions, prototype pollution and a CSRF simulation.
- **Vulnerable and secure modes** for every challenge, switched with one
  click. Both versions sit side by side in the code, marked with
  `// VULNERABLE:` and `// SECURE:` comments.
- **Random flags** in the format `COBWEB{...}`, generated on each install, so
  nobody can copy them from the source code.
- **A real admin bot**: a headless browser that logs in as the admin and opens
  reviews, uploads and reported links, so XSS challenges have a real victim.
- **A request catcher** at `/catcher` that records anything your attacks send out.
- **Lab guards** that stay on in every mode, so even the vulnerable app can't
  reach the internet or run code on your machine.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/product.png" alt="A product page with a large picture, star rating, price and Add to cart button"></td>
    <td width="50%"><img src="docs/screenshots/cart.png" alt="The cart with three items, quantities and an order summary with a coupon field"></td>
  </tr>
  <tr>
    <td align="center"><b>Product pages</b> with ratings and reviews</td>
    <td align="center"><b>A real cart</b> with coupons and checkout</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/challenges.png" alt="The challenges page: cards with category, difficulty and a vulnerable or secure mode switch"></td>
    <td width="50%"><img src="docs/screenshots/scoreboard.png" alt="The scoreboard with a progress bar, a flag form and the list of challenges"></td>
  </tr>
  <tr>
    <td align="center"><b>Challenges</b>, each with a vulnerable/secure switch</td>
    <td align="center"><b>Scoreboard</b> to submit flags and track progress</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile.png" alt="The shop on a phone: two product cards per row with prices and Add to cart buttons" width="300">
  <br>
  <b>On a phone</b>
</p>

## Quick start

### With Docker and automatic updates (recommended for AMD64)

Install [Docker](https://docs.docker.com/get-docker/) with Docker Compose
and Git. If you use Docker Desktop, start it first. If you already have
the repository, open a terminal in its root. Existing users can get the
launchers once with `git pull --ff-only` on a clean main branch.

```
git clone https://github.com/Rishi0x1/Cobweb-market.git
cd Cobweb-market
```

Start Docker Desktop, then run one command each time you want to play.
Windows uses the shell bundled with Git for Windows. Linux and macOS need
`sh`, `curl`, `awk` and `grep`.

| Action | Windows PowerShell | Linux / macOS |
| --- | --- | --- |
| Start with automatic updates | `.\start.cmd` | `./start.sh` |
| Check versions without starting Docker | `.\start.cmd --check` | `./start.sh --check` |
| Show available updates in the shop and stay on the installed version | `.\start.cmd --notify` | `./start.sh --notify` |
| Apply the stable update now | `.\start.cmd --update` | `./start.sh --update` |
| Start using only cached images | `.\start.cmd --offline` | `./start.sh --offline` |

Open the printed address (usually http://127.0.0.1:3000). Stop the lab with
`docker compose down`. Keep the same checkout and Compose project name to
reuse your database and uploads. Never expose the shop publicly.

The launcher checks [stable releases](https://github.com/Rishi0x1/Cobweb-market/releases/latest)
at startup. It downloads all three versioned images before switching over.
It saves the healthy version in `.cobweb/version` after the services pass
their checks. The first run needs internet access unless the matching images
are already on disk. Keep previous images cached for recovery. If an upgrade
fails, the launcher tries the previous version. This restores containers,
not a database snapshot. Back up important data before updating.

The launcher updates Docker images only. It leaves your checkout, local
configuration and npm installation alone. Check [release notes](CHANGELOG.md)
for any launcher or Compose changes that require a Git pull. The application
has no access to the Docker socket. If a launch is interrupted, confirm no
launcher is running before removing an empty `.cobweb/lock` directory.

Maintainers should update the app version in `package.json` and the lockfile,
add release notes to `CHANGELOG.md`, then push a matching stable tag such as
`v1.3.0`. GitHub Actions tests the launcher and publishes the GitHub release
after all three images build. A push to `main` alone does not trigger updates.
Keep migrations in `src/db/migrations/` compatible with the previous version
so it can still start if the new containers fail.

### Building from source (development and ARM)

Run `docker compose up --build` from the repository root. Press Ctrl+C to stop.

This builds the shop, admin bot and internal services from your checkout.
The first build downloads Chromium and can take several minutes. Wait for
the shop's startup message. Only the shop publishes a host port, on loopback.

Published images currently target Linux AMD64. If you see “no matching
manifest” on ARM, use the source build above.

### Checking Docker startup

Run `docker compose ps` in a second terminal. The shop, bot and internal
API should all show `healthy`. Use `docker compose logs --tail 50` to diagnose
a service that exits or stays unhealthy. To verify Chromium too, open
**Request catcher**, send a test visit and reload after a few seconds.

If Docker reports **Pool overlaps**, a stopped project can still hold the
network. Run `docker compose down` in the old checkout if you no longer
need it running. This keeps the database and uploads. Avoid `-v` unless
you intend to delete them.

To run a separate copy or resolve **port already allocated**, put the
following lines in the new checkout's local `.env` file. Use an unused
port and an unused third octet (0–255) for the private network.

```dotenv
COBWEB_PORT=18327
COBWEB_LAB_OCTET=185
```

Run `docker compose -p cobweb-second up --build` and open
http://127.0.0.1:18327. Use the same `-p cobweb-second` for subsequent
Compose commands in this copy. The example selects `172.30.185.0/24`
for both the private network and the lab guard. Defaults are port 3000
and `172.30.83.0/24`. The bot and internal API stay private.

### In GitHub Codespaces

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Rishi0x1/Cobweb-market)

When the Codespace has started, run `docker compose up --build` in its
terminal and open the forwarded port 3000.

**Keep the port private.** Codespaces makes forwarded ports private by
default, so only you can open them. Never change it to public.

### With npm

You need Node.js 24 or newer. In the project root, run the following
commands. In Windows PowerShell, use `npm.cmd` in place of `npm` if script
execution is restricted.

```
npm ci --ignore-scripts
npm run dev
```

Open http://127.0.0.1:3000. Some challenges need extra helpers, each in its
own terminal:

| Command | What it runs | Needed for |
| ------- | ------------ | ---------- |
| `npm run bot:install` | Installs the admin bot and downloads Chromium (about 150 MB), once | The bot |
| `npm run bot` | The admin bot | The XSS and upload challenges |
| `npm run lab` | The fake internal services | The SSRF challenge |

Use the same hostname throughout a session. If a profile or simulator form
expires after a restart, reopen the page and submit the fresh form.
New challenge entries appear on startup without resetting your progress.

## How to play

1. Open **Challenges** in the dark "Practice lab" bar at the top of every page.
   Each challenge has a short description and a difficulty from 1 (●○○○) to 4 (●●●●).
2. Log in with a sample account, `alice` / `alice-loves-spiders` or
   `bob` / `bob-builds-webs`, or sign up.
3. Find a flag, `COBWEB{...}`, and submit it on the **Scoreboard**.
4. Switch the challenge to **secure** on the Challenges page and try your
   attack again. It should fail. Then read both versions in the code.

Useful tools: your browser's DevTools, and
[Burp Suite Community Edition](https://portswigger.net/burp/communitydownload).
The **Request catcher** records any request sent to `/catcher/...`, for when
you need somewhere to send stolen data.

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
| Unwanted Gift | CSRF simulation | ●●○○ |

## Resetting

Reset the database (new flags, all challenges back to vulnerable, sample data
restored):

```
npm run seed                          # with npm
docker compose exec app npm run seed  # with Docker
```

The prototype pollution challenge changes the running server's memory. Use
the **Clean up prototype pollution** button on the Challenges page, or restart
the app.

With Docker, `docker compose down -v` deletes the database and uploads
volumes completely.

<details>
<summary><b>Settings</b> (environment variables)</summary>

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

</details>

<details>
<summary><b>Project layout</b></summary>

```
src/
  server.js          starts the server
  app.js             Express setup and middleware
  config/            the list of challenges
  db/                schema, connection and sample data
  middleware/        login checks, cart count, errors and challenge helpers
  routes/            one file per area of the shop
  views/             EJS templates
  public/            CSS, browser JavaScript and the SVG illustrations
  lab-guard*.js      the always-on safety layers
services/
  bot/               the admin bot (Playwright and Chromium)
  internal-api/      the fake internal services for SSRF
docs/                the banner and screenshots in this README
```

</details>

## Contributing

Ideas, fixes and new challenges are welcome. Please open an issue first to
talk about a new challenge. Each one needs:

- an entry in `src/config/challenges.js`
- a vulnerable and a secure version behind `isVulnerable('<id>')`, marked
  with `// VULNERABLE:` and `// SECURE:` comments
- a flag placed with `getFlag('<id>')`, never written in the code

Challenges must never allow code execution on the server, and planted
"secrets" must look obviously fake. To report a bug in the lab's safety
layers, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
