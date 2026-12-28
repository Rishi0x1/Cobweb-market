# Cobweb Market releases

## 1.3.0

- Start the lab with automatic stable release checks on Windows, Linux and macOS.
- Check for updates manually, use notification mode, or start offline with cached images.
- Keep the last healthy image version for recovery. Existing accounts, uploads,
  challenge flags and progress stay in the same named volumes.
- Apply database changes transactionally on startup. The first migration
  adds an index for order history.
- Configure the loopback port and private subnet for a second installation.

### Upgrading from 1.2.0

Update your checkout once with `git pull --ff-only` on a clean main branch.
Run `.\start.cmd` or `./start.sh` from the same folder as before. No database
reset is needed. Future image updates use the launcher.
