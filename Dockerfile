# "slim" is Debian with most extras removed. It uses the same standard C
# library (glibc) as most Linux systems, so native modules such as
# better-sqlite3 can install ready-made binaries instead of compiling.
FROM node:24-slim

# Tells Express and other libraries to run in production mode,
# for example with view caching on and less detail in error output.
ENV NODE_ENV=production

WORKDIR /app

# Copy only the package files first. Docker caches each step, so as long as
# these two files are unchanged, the slow install below is reused even when
# the source code changes.
COPY package.json package-lock.json ./

# `npm ci` installs exactly the versions in package-lock.json, so every build
# gets the same dependencies. --omit=dev skips packages only needed while developing.
# --ignore-scripts stops packages running their own install commands. None of
# ours need one: better-sqlite3 ships ready-made binaries for every platform in
# its prebuilds/ folder, but npm would otherwise try to compile it from C++
# source, which fails here because this slim image has no compiler or Python.
# It's also safer: install scripts are a favourite trick of malicious packages.
RUN npm ci --omit=dev --ignore-scripts

COPY src ./src

# The app runs as "node" below, which can't write anywhere in /app. Create the
# database and upload folders now, while we're still root, and give them to
# that user. docker-compose mounts a volume on each; the first time an empty
# volume is mounted, Docker copies the folder's owner into it, so "node" can
# write there too.
RUN mkdir -p /app/data /app/uploads && chown node:node /app/data /app/uploads

# The official Node image includes a non-root user called "node". If the app
# is ever compromised, the attacker only gets this user's limited rights.
# The files copied above belong to root, so this user can read the code but not change it.
USER node

# Documents which port the app uses. It doesn't publish it; docker-compose does that.
EXPOSE 3000

# Run node directly rather than `npm start`, so stop signals from Docker
# reach our process instead of stopping at npm.
CMD ["node", "src/server.js"]
