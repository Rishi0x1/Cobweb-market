# Installing Cobweb Market

[Project home](../README.md) · [Docker](#docker) · [Codespaces](#github-codespaces) · [Node.js](#nodejs-and-npm) · [Troubleshooting](#troubleshooting)

> [!WARNING]
> Cobweb Market contains deliberate vulnerabilities. Run your own copy on
> loopback or in a **private** Codespace. Keep ports private, use sample
> credentials and never enter personal information.

## Choose a setup

| Setup | What you need | What starts |
| --- | --- | --- |
| [Docker](#docker) | Git, Docker with Compose, x64 computer | All services with release updates |
| [GitHub Codespaces](#github-codespaces) | GitHub account with Codespaces access | All services in a private workspace |
| [Build from source](#build-from-source) | Git and Docker with Compose | All services from your local code |
| [Node.js and npm](#nodejs-and-npm) | Git, Node.js 24+ and npm | Shop first, helpers in separate terminals |

Choose one method. Docker and npm use separate databases and both default to
port 3000. Switching methods can make your progress appear to be missing.

## Docker

### 1. Check prerequisites

- **Windows** — Install [Git for Windows](https://git-scm.com/download/win)
  and [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/).
  Start Docker Desktop, use Linux containers and open PowerShell.
- **Linux or Kali** — Install Git and [Docker Engine](https://docs.docker.com/engine/install/)
  with the Compose plugin. Check that your user can run Docker commands.
- **macOS** — Install Git and [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/).
  On Apple Silicon, follow [Build from source](#build-from-source).
- **WSL** — See [Kali Linux and WSL](#kali-linux-and-wsl) before cloning.

Run these checks in the terminal you plan to use:

```sh
git --version
docker compose version
docker info
```

The first two commands should print versions. Look for a **Server** section
in `docker info`. If it reports an error, [fix Docker access](#troubleshooting)
before continuing. The launcher needs a recent Docker Compose with
`up --wait` and `pull --policy missing`. You do not need Node.js on the host.

### 2. Clone the repository

```sh
git clone https://github.com/Rishi0x1/Cobweb-market.git
cd Cobweb-market
```

Already cloned it? Open the folder containing `docker-compose.yml`. Run
all remaining commands from there. If your checkout predates the launcher,
run `git pull --ff-only` on a clean `main` branch first.

### 3. Launch the lab

**Windows PowerShell**

```powershell
.\start.cmd
```

**Linux or Intel macOS**

```sh
./start.sh
```

The Windows launcher uses Git for Windows. The Unix launcher needs `sh`,
`curl`, `awk` and `grep`. If the file lost its executable permission, use
`sh ./start.sh`. Allow several minutes for the first image download.

### 4. Verify the installation

Wait for the printed address, normally **http://127.0.0.1:3000**. The
launcher returns to the prompt and leaves the containers running.

```sh
docker compose ps
```

| Service | Expected status | Purpose |
| --- | --- | --- |
| `app` | healthy | Shop, challenges and scoreboard |
| `bot` | healthy | Chromium visits for reviews, uploads and reports |
| `internal-api` | healthy | Simulated stock API and image service |

Only the shop publishes a host port. Open the printed address on the
computer running Docker. A friend's `127.0.0.1` points to their own machine.

### 5. Sign in and play

| Username | Password |
| --- | --- |
| `alice` | `alice-loves-spiders` |
| `bob` | `bob-builds-webs` |

1. Log in and open **Challenges**. You should see 12 challenges in v1.3.0.
2. Open **Request catcher**, select **Send the bot a test visit**, wait a
   few seconds and reload. A request containing `bot-test` confirms that
   Chromium can reach the shop.
3. Follow [How to play](../README.md#how-to-play) to start your first challenge.

### 6. Stop and resume

```sh
docker compose down
```

Your database and uploads stay in named volumes. To resume, start Docker,
return to the same directory and repeat [step 3](#3-launch-the-lab).
Keep the same Compose project name. Adding `-v` deletes those volumes.

## Updates and offline use

| Action | Windows PowerShell | Linux / macOS |
| --- | --- | --- |
| Start with automatic updates | `.\start.cmd` | `./start.sh` |
| Check versions without starting Docker | `.\start.cmd --check` | `./start.sh --check` |
| Show available updates in the shop and stay on the installed version | `.\start.cmd --notify` | `./start.sh --notify` |
| Apply the stable update now | `.\start.cmd --update` | `./start.sh --update` |
| Start using only cached images | `.\start.cmd --offline` | `./start.sh --offline` |

The launcher checks [stable releases](https://github.com/Rishi0x1/Cobweb-market/releases/latest)
at startup. It downloads all three versioned images before switching over.
It saves the healthy version in `.cobweb/version` after the services pass
their checks. The first run needs internet access unless the matching images
are already on disk. Keep previous images cached for recovery. If an upgrade
fails, the launcher tries the previous version. This restores containers,
not a database snapshot. Back up important data before updating.

The launcher updates Docker images only. It leaves your checkout, local
configuration and npm installation alone. Check [release notes](../CHANGELOG.md)
for any launcher or Compose changes that require a Git pull. The application
has no access to the Docker socket. If a launch is interrupted, confirm no
launcher is running before removing an empty `.cobweb/lock` directory.

## GitHub Codespaces

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Rishi0x1/Cobweb-market)

1. Sign in to GitHub, open the link above and create a Codespace on `main`.
2. Wait for the development container to finish setting up. In its terminal run
   `docker compose up --build`. Keep that terminal open.
3. In the **Ports** tab, find port **3000**. Confirm its visibility is
   **Private**, then select **Open in Browser**. Use that forwarded URL
   instead of your computer's localhost address.
4. Sign in with a [sample account](#5-sign-in-and-play). When finished,
   press Ctrl+C in the terminal and stop the Codespace. Reopen the same
   Codespace to resume. Deleting it removes its local data.

## Build from source

Use this path for development or if published AMD64 images do not match
your processor. Follow Docker steps 1 and 2, then run:

```sh
docker compose up --build
```

Leave the terminal open. Once the shop starts, [verify the services](#4-verify-the-installation)
from a second terminal. Press Ctrl+C to stop. For later updates, pull the
source changes on a clean branch and repeat the build command. Native ARM
builds depend on the availability of compatible base images and packages.

## Node.js and npm

Install [Node.js](https://nodejs.org/) 24 or newer with npm and Git.
[Clone the repository](#2-clone-the-repository) and open its root. Use
`npm.cmd` instead of `npm` if PowerShell blocks scripts.

**Terminal 1 — shop**

```sh
node --version
npm --version
npm ci --ignore-scripts
npm run dev
```

Wait for `Cobweb Market is running at http://127.0.0.1:3000`, then open
that address. Keep this terminal running. The first start creates the
database automatically. You do not need to run `npm run seed`.

**Terminal 2 — admin bot** (stored XSS, DOM XSS and avatar upload)

Open another terminal in the project root. Run the installer once to
download Chromium, then start the bot.

```sh
npm run bot:install
npm run bot
```

**Terminal 3 — internal services** (avatar import and SSRF)

```sh
npm run lab
```

Stop each process with Ctrl+C. To resume, start the three processes again.
After a source update, run `npm ci --ignore-scripts` again if dependencies
changed. Use the same hostname throughout a session and reload open forms
after a restart.

## Kali Linux and WSL

Choose one environment for the checkout and the tools. For Windows Docker
Desktop, the simplest path is to clone into a Windows folder from PowerShell
and use `.\start.cmd`. For Linux development, clone under your WSL home
directory and run the following in your Linux shell:

```sh
command -v node
command -v npm
node -p "process.platform"
node --version
```

Expect Linux paths, `linux` and Node 24 or later. If npm points into
`/mnt/c/`, Windows CMD can discard the WSL working directory. Symptoms include
`UNC paths are not supported` and `Cannot find module 'C:\Windows\src\server.js'`.

Install [Node and npm inside WSL](https://learn.microsoft.com/en-us/windows/dev-environment/javascript/nodejs-on-wsl),
reopen the Linux shell and repeat the checks. From the project root, run
`npm ci --ignore-scripts` with Linux npm, then `npm run dev`. If dependencies
are already installed, `node --watch src/server.js` starts the shop directly
with Linux Node. Avoid sharing `node_modules` between Windows and Linux.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Connection refused | Check the printed URL and use HTTP locally. For Docker, run `docker compose ps` and inspect the logs below. For npm, keep the server terminal open and check its first error. For Codespaces, open the private forwarded port. |
| Cannot connect to Docker | Start Docker Desktop or Docker Engine, then retry `docker info`. On Linux with systemd, check `systemctl status docker`. |
| Permission denied on `/var/run/docker.sock` | Follow [Docker's Linux access guidance](https://docs.docker.com/engine/install/linux-postinstall/). Docker group access grants root-level privileges. Do not make the socket world-writable. |
| Missing `bcryptjs` or another module | Stop the watcher with Ctrl+C. Run `npm ci --ignore-scripts` beside `package.json`, then restart `npm run dev`. |
| CMD mentions `C:\Windows` | Follow the [WSL checks](#kali-linux-and-wsl). |
| No matching manifest | See [Build from source](#build-from-source). |
| Bot test never arrives | Check the bot logs, or start `npm run bot` if using npm. Wait for queued visits before retrying. |
| Profile form returns 403 after a restart | Reload the profile to get a fresh form token. |

### Docker diagnostics

```sh
docker compose ps -a
docker compose logs --tail 50
```

If you need help, include your OS, setup method, failing command and first
error. Remove cookies, flags, credentials and personal details from logs.

### Port or network conflicts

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

For a single installation with only a port conflict, set just
`COBWEB_PORT=18327` in `.env` and rerun your usual launcher. Keep the same
project name to preserve access to your existing progress.
